import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { gh } from "../api/github";
import type { CommitListResponse, Branch, BranchListResponse, PullListResponse, PullItem } from "../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#d29922", "#f778ba", "#a371f7", "#39c5cf", "#ff9532", "#79c0ff"];
const PR_COLOR = "#db61a2";
const MAX_BRANCHES = 8;
const MAX_COMMITS_PER_BRANCH = 80;

interface GraphNode {
  sha: string;
  lane: number;
  row: number;
}

interface ParsedCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  parents: string[];
}

function computeLayout(commits: ParsedCommit[]): { nodes: Map<string, GraphNode>; laneCount: number } {
  const laneSlots: (string | null)[] = [];
  let laneCount = 0;
  const placed = new Set<string>();
  const nodes = new Map<string, GraphNode>();

  commits.forEach((c, row) => {
    let lane = -1;
    for (let l = 0; l < laneCount; l++) {
      if (laneSlots[l] === c.sha) { lane = l; break; }
    }
    if (lane === -1) lane = laneCount++;

    laneSlots[lane] = c.parents[0] ?? null;

    c.parents.slice(1).forEach((p) => {
      if (placed.has(p) || laneSlots.includes(p)) return;
      laneSlots[laneCount] = p;
      laneCount++;
    });

    placed.add(c.sha);
    nodes.set(c.sha, { sha: c.sha, lane, row });
  });

  return { nodes, laneCount };
}

const X_GAP = 1.7;
const Y_GAP = 1.1;

function position3D(node: GraphNode, laneCount: number): [number, number, number] {
  const x = (node.lane - (laneCount - 1) / 2) * X_GAP;
  const y = -node.row * Y_GAP;
  return [x, y, 0];
}

function curvePoints(from: THREE.Vector3, to: THREE.Vector3): [number, number, number][] {
  const mid = new THREE.Vector3().lerpVectors(from, to, 0.5);
  mid.x = (from.x + to.x) / 2 + (to.x - from.x) * 0.15;
  mid.y = (from.y + to.y) / 2;
  mid.z += 0.6;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  return curve.getPoints(24).map((v) => [v.x, v.y, v.z]);
}

function CommitNode({ node, color, laneCount, onClick, selected }: {
  node: GraphNode;
  color: string;
  laneCount: number;
  onClick: () => void;
  selected: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const radius = selected ? 0.34 : hovered ? 0.3 : 0.24;
  return (
    <mesh
      position={position3D(node, laneCount)}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <sphereGeometry args={[radius, 20, 20]} />
      <meshStandardMaterial color={selected || hovered ? "#ffffff" : color} roughness={0.35} metalness={0.15} />
    </mesh>
  );
}

function BranchLabel({ node, laneCount, branch }: { node: GraphNode; laneCount: number; branch: string }) {
  const [x, y, z] = position3D(node, laneCount);
  return (
    <Html position={[x, y, z]} center distanceFactor={26} zIndexRange={[10, 0]}>
      <span style={{
        background: "rgba(13,17,23,0.9)",
        border: "1px solid #30363d",
        color: "#58a6ff",
        borderRadius: 999,
        padding: "2px 10px",
        fontSize: 12,
        whiteSpace: "nowrap",
        fontFamily: "ui-monospace, Menlo, monospace",
      }}>
        {branch}
      </span>
    </Html>
  );
}

export default function Graph3DTab({ owner, repo, defaultBranch }: { owner: string; repo: string; defaultBranch: string }) {
  const [commits, setCommits] = useState<ParsedCommit[] | null>(null);
  const [headByBranch, setHeadByBranch] = useState<Map<string, string>>(new Map());
  const [prs, setPrs] = useState<PullItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const branchList: Branch[] = await gh<BranchListResponse>(`/repos/${owner}/${repo}/branches?per_page=30`);
        const ordered = [
          branchList.find((b) => b.name === defaultBranch),
          ...branchList.filter((b) => b.name !== defaultBranch),
        ].filter(Boolean).slice(0, MAX_BRANCHES) as Branch[];

        const lists = await Promise.all(
          ordered.map((b) => gh<CommitListResponse>(`/repos/${owner}/${repo}/commits?sha=${b.name}&per_page=${MAX_COMMITS_PER_BRANCH}`))
        );
        const openPrs = await gh<PullListResponse>(`/repos/${owner}/${repo}/pulls?state=open&per_page=20`).catch(() => []);

        if (cancelled) return;

        const bySha = new Map<string, ParsedCommit>();
        lists.forEach((list) =>
          list.forEach((c) => {
            if (!bySha.has(c.sha)) {
              bySha.set(c.sha, {
                sha: c.sha,
                message: c.commit.message.split("\n")[0],
                author: c.author?.login ?? c.commit.author?.name ?? "inconnu",
                date: c.commit.author?.date ?? "",
                parents: c.parents.map((p) => p.sha),
              });
            }
          })
        );

        const sorted = [...bySha.values()].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );

        setHeadByBranch(new Map(ordered.map((b) => [b.name, b.commit.sha])));
        setPrs(openPrs.filter((pr) => bySha.has(pr.head.sha) && bySha.has(pr.base.sha)));
        setCommits(sorted);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Erreur");
      }
    })();
    return () => { cancelled = true; };
  }, [owner, repo, defaultBranch]);

  const { layout, parsedBySha } = useMemo(() => {
    void commits;
    const map = new Map<string, ParsedCommit>();
    commits?.forEach((c) => map.set(c.sha, c));
    return { layout: commits ? computeLayout(commits) : null, parsedBySha: map };
  }, [commits]);

  const laneCount = layout?.laneCount ?? 1;

  const rows = commits?.length ?? 0;
  const centerY = (rows - 1) * Y_GAP * 0.5;
  const camY = rows > 12 ? centerY : 0;
  const camZ = Math.max(14, Math.min(rows * Y_GAP * 0.9 + laneCount * X_GAP * 0.4, 90));

  if (error) return <div className="error-box">{error}</div>;
  if (!layout || !commits) return <div className="spinner-line">Construction du graphe 3D…</div>;
  if (commits.length === 0) return <div className="empty-state">Dépôt vide — rien à afficher en 3D.</div>;

  const selectedCommit = selected ? parsedBySha.get(selected) : null;

  return (
    <div className="graph-layout">
      <div className="graph-canvas">
        <Canvas camera={{ position: [0, camY, camZ], fov: 50 }} onPointerMissed={() => setSelected(null)}>
          <color attach="background" args={["#010409"]} />
          <ambientLight intensity={0.8} />
          <directionalLight position={[10, 10, 20]} intensity={1.2} />
          <group position={[0, centerY, 0]}>
            {commits.map((c) => {
              const node = layout.nodes.get(c.sha)!;
              const color = LANE_COLORS[node.lane % LANE_COLORS.length];
              return (
                <CommitNode
                  key={c.sha}
                  node={node}
                  color={color}
                  laneCount={laneCount}
                  onClick={() => setSelected(c.sha)}
                  selected={selected === c.sha}
                />
              );
            })}

            {commits.flatMap((c) =>
              c.parents
                .map((pSha) => ({ child: c, parent: layout.nodes.get(pSha) }))
                .filter((e) => e.parent)
                .map(({ child, parent }) => {
                  const childNode = layout.nodes.get(child.sha)!;
                  const from = new THREE.Vector3(...position3D(childNode, laneCount));
                  const to = new THREE.Vector3(...position3D(parent!, laneCount));
                  const color = LANE_COLORS[childNode.lane % LANE_COLORS.length];
                  return <Line key={`${child.sha}-${parent!.sha}`} points={curvePoints(from, to)} color={color} lineWidth={1.4} transparent opacity={0.9} />;
                })
            )}

            {[...headByBranch.entries()].map(([branch, sha]) => {
              const node = layout.nodes.get(sha);
              if (!node) return null;
              return <BranchLabel key={branch} node={node} laneCount={laneCount} branch={branch} />;
            })}

            {prs.map((pr) => {
              const head = layout.nodes.get(pr.head.sha);
              const base = layout.nodes.get(pr.base.sha);
              if (!head || !base || head.row === base.row) return null;
              const from = new THREE.Vector3(...position3D(head, laneCount));
              const to = new THREE.Vector3(...position3D(base, laneCount));
              const pts = curvePoints(from, to);
              pts.forEach((p) => (p[2] += 1.2));
              const mid = pts[12];
              return (
                <group key={`pr-${pr.number}`}>
                  <Line points={pts} color={PR_COLOR} lineWidth={1.6} transparent opacity={0.75} />
                  <Html position={mid} center distanceFactor={30} zIndexRange={[9, 0]}>
                    <a
                      href={pr.html_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        background: "rgba(219,97,162,0.15)",
                        border: `1px solid ${PR_COLOR}`,
                        color: "#ff9bce",
                        borderRadius: 999,
                        padding: "2px 10px",
                        fontSize: 12,
                        whiteSpace: "nowrap",
                        textDecoration: "none",
                      }}
                    >
                      PR #{pr.number} — {pr.title}
                    </a>
                  </Html>
                </group>
              );
            })}
          </group>
          <OrbitControls enableDamping dampingFactor={0.1} />
        </Canvas>
      </div>

      {selectedCommit && (
        <div className="commit-panel">
          <button className="close" onClick={() => setSelected(null)} aria-label="fermer">×</button>
          <h4>{selectedCommit.message}</h4>
          <div className="sha-line">
            <span className="sha-chip">{selectedCommit.sha.slice(0, 10)}</span>
          </div>
          <p className="muted">
            par {selectedCommit.author}
            {selectedCommit.date && ` · ${new Date(selectedCommit.date).toLocaleString("fr-FR")}`}
          </p>
          <p className="muted">{selectedCommit.parents.length > 1 ? `commit de fusion (${selectedCommit.parents.length} parents)` : ""}</p>
          <a
            href={`https://github.com/${owner}/${repo}/commit/${selectedCommit.sha}`}
            target="_blank"
            rel="noreferrer"
          >
            Ouvrir sur GitHub ↗
          </a>
        </div>
      )}

      <div className="graph-legend">
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Légende</div>
        {[...headByBranch.keys()].map((branch, i) => (
          <div className="legend-row" key={branch}>
            <span className="legend-dot" style={{ background: LANE_COLORS[i % LANE_COLORS.length] }} />
            {branch}
          </div>
        ))}
        {prs.length > 0 && (
          <div className="legend-row">
            <span className="legend-dot" style={{ background: PR_COLOR }} />
            pull requests ({prs.length})
          </div>
        )}
        <div className="legend-row muted">surf : orbiter · molette : zoom</div>
      </div>

      <div className="graph-hint">
        {commits.length} commits · {headByBranch.size} branches · {prs.length} PRs ouvertes — cliquez un nœud pour le détail
      </div>
    </div>
  );
}
