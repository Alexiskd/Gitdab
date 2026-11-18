import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import type { ReactNode } from "react";
import type { CommitListResponse, Branch, BranchListResponse, PullListResponse, PullItem } from "../../api/github";
import { gh } from "../../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#d29922", "#f778ba", "#a371f7", "#39c5cf", "#ff9532", "#79c0ff"];
const PR_COLOR = "#db61a2";
export const MAX_BRANCHES = 8;
export const MAX_COMMITS_PER_BRANCH = 80;

export interface ParsedCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  parents: string[];
}

export interface GraphNode {
  sha: string;
  lane: number;
  row: number;
}

export function computeLayout(commits: ParsedCommit[]): {
  nodes: Map<string, GraphNode>;
  laneCount: number;
  maxDegree: number;
} {
  const laneSlots: (string | null)[] = [];
  let laneCount = 0;
  let maxDegree = 1;
  const placed = new Set<string>();
  const nodes = new Map<string, GraphNode>();

  commits.forEach((c, row) => {
    let lane = -1;
    for (let l = 0; l < laneCount; l++) {
      if (laneSlots[l] === c.sha) {
        lane = l;
        break;
      }
    }
    if (lane === -1) lane = laneCount++;

    laneSlots[lane] = c.parents[0] ?? null;

    c.parents.slice(1).forEach((p) => {
      if (placed.has(p) || laneSlots.includes(p)) return;
      laneSlots[laneCount] = p;
      laneCount++;
    });

    maxDegree = Math.max(maxDegree, c.parents.length);
    placed.add(c.sha);
    nodes.set(c.sha, { sha: c.sha, lane, row });
  });

  return { nodes, laneCount, maxDegree };
}

const X_GAP = 1.7;
const Y_GAP = 1.15;

const laneColor = (lane: number) => LANE_COLORS[lane % LANE_COLORS.length];

export function loadGraphData(owner: string, repo: string, defaultBranch: string) {
  return (async () => {
    const branchList: Branch[] = await gh<BranchListResponse>(`/repos/${owner}/${repo}/branches?per_page=30`);
    const ordered = [
      branchList.find((b) => b.name === defaultBranch),
      ...branchList.filter((b) => b.name !== defaultBranch),
    ].filter(Boolean).slice(0, MAX_BRANCHES) as Branch[];

    const lists = await Promise.all(
      ordered.map((b) =>
        gh<CommitListResponse>(`/repos/${owner}/${repo}/commits?sha=${b.name}&per_page=${MAX_COMMITS_PER_BRANCH}`)
      )
    );
    const openPrs = await gh<PullListResponse>(`/repos/${owner}/${repo}/pulls?state=open&per_page=20`).catch(() => []);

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

    const commits = [...bySha.values()].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    return {
      commits,
      headByBranch: new Map(ordered.map((b) => [b.name, b.commit.sha])),
      prs: openPrs.filter((pr) => bySha.has(pr.head.sha) && bySha.has(pr.base.sha)),
    };
  })();
}

function nodePosition(node: GraphNode, laneCount: number): THREE.Vector3 {
  const x = (node.lane - (laneCount - 1) / 2) * X_GAP;
  const y = -node.row * Y_GAP;
  const z = node.row % 2 === 0 ? 0.45 : -0.45;
  return new THREE.Vector3(x, y, z);
}

function commitRadius(commit: ParsedCommit): number {
  return 0.2 + Math.max(0, commit.parents.length - 1) * 0.09;
}

function CommitMesh({ commit, node, laneCount, selected, onSelect }: {
  commit: ParsedCommit;
  node: GraphNode;
  laneCount: number;
  selected: boolean;
  onSelect: (sha: string) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const position = useMemo(() => nodePosition(node, laneCount), [node, laneCount]);
  const baseColor = useMemo(() => new THREE.Color(laneColor(node.lane)), [node.lane]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    meshRef.current.scale.setScalar((selected ? 1.5 : 1) * (1 + Math.sin(t * 1.6 + node.row) * 0.05));
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(commit.sha);
      }}
      onPointerOver={(e) => e.stopPropagation()}
    >
      <sphereGeometry args={[commitRadius(commit), 24, 24]} />
      <meshStandardMaterial
        color={selected ? "#ffffff" : baseColor}
        emissive={baseColor}
        emissiveIntensity={selected ? 1.4 : 0.55}
        roughness={0.3}
        metalness={0.35}
      />
    </mesh>
  );
}

function EdgeMesh({ from, to, colorFrom, colorTo }: {
  from: THREE.Vector3;
  to: THREE.Vector3;
  colorFrom: string;
  colorTo: string;
}) {
  const { points, vertexColors } = useMemo(() => {
    const mid = new THREE.Vector3().lerpVectors(from, to, 0.5);
    mid.x += (to.x - from.x) * 0.18;
    mid.z += 1.1 + Math.abs(to.y - from.y) * 0.15;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const pts = curve.getPoints(28);
    const a = new THREE.Color(colorFrom);
    const b = new THREE.Color(colorTo);
    const cols: [number, number, number][] = pts.map((_, i) => {
      const c = a.clone().lerp(b, i / (pts.length - 1));
      return [c.r, c.g, c.b];
    });
    return { points: pts, vertexColors: cols };
  }, [from, to, colorFrom, colorTo]);

  return <Line points={points} vertexColors={vertexColors} lineWidth={1.6} transparent opacity={0.85} />;
}

function HeadRing({ node, laneCount }: { node: GraphNode; laneCount: number }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const position = useMemo(() => nodePosition(node, laneCount), [node, laneCount]);
  useFrame(({ clock }) => {
    if (ringRef.current) ringRef.current.rotation.z = clock.getElapsedTime() * 0.8;
  });
  return (
    <mesh ref={ringRef} position={position}>
      <torusGeometry args={[0.38, 0.035, 12, 40]} />
      <meshBasicMaterial color={laneColor(node.lane)} transparent opacity={0.9} />
    </mesh>
  );
}

function BranchTag({ node, laneCount, label }: { node: GraphNode; laneCount: number; label: string }) {
  const position = useMemo(() => nodePosition(node, laneCount), [node, laneCount]);
  return (
    <Html position={position} center distanceFactor={26} zIndexRange={[30, 10]}>
      <span
        style={{
          background: "rgba(2, 6, 12, 0.9)",
          border: `1px solid ${laneColor(node.lane)}`,
          boxShadow: `0 0 12px ${laneColor(node.lane)}55`,
          color: laneColor(node.lane),
          borderRadius: 999,
          padding: "2px 10px",
          fontSize: 12,
          fontWeight: 600,
          whiteSpace: "nowrap",
          fontFamily: "ui-monospace, Menlo, monospace",
        }}
      >
        {label}
      </span>
    </Html>
  );
}

function PRRibbon({ from, to, onClick }: { from: THREE.Vector3; to: THREE.Vector3; onClick: () => void }) {
  const { points } = useMemo(() => {
    const start = from.clone().add(new THREE.Vector3(0, 0, 1.6));
    const end = to.clone().add(new THREE.Vector3(0, 0, 1.6));
    const mid = new THREE.Vector3().lerpVectors(start, end, 0.5);
    mid.z += 1.4;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    return { points: curve.getPoints(36) };
  }, [from, to]);

  return (
    <mesh onClick={onClick}>
      <tubeGeometry args={[new THREE.CatmullRomCurve3(points), 40, 0.05, 8, false]} />
      <meshBasicMaterial color={PR_COLOR} transparent opacity={0.55} />
    </mesh>
  );
}

function FloatingGroup({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const baseY = useRef(0);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    if (baseY.current === 0) baseY.current = ref.current.position.y;
    ref.current.position.y = baseY.current + Math.sin(clock.getElapsedTime() * 0.5) * 0.18;
  });
  return <group ref={ref}>{children}</group>;
}

export default function GraphScene({ commits, layout, headByBranch, prs, selected, onSelect }: {
  commits: ParsedCommit[];
  layout: { nodes: Map<string, GraphNode>; laneCount: number };
  headByBranch: Map<string, string>;
  prs: PullItem[];
  selected: string | null;
  onSelect: (sha: string | null) => void;
}) {
  const { nodes, laneCount } = layout;
  const rows = commits.length;
  const centerY = ((rows - 1) * Y_GAP) / 2;
  const camY = rows > 12 ? centerY : 0;
  const camZ = Math.max(14, Math.min(rows * Y_GAP * 0.9 + laneCount * X_GAP * 0.4, 90));

  return (
    <Canvas
      camera={{ position: [0, camY, camZ], fov: 50 }}
      dpr={[1, 2]}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={["#02060c"]} />
      <fog attach="fog" args={["#02060c", Math.min(camZ + 25, 70), Math.max(120, camZ * 2.2)]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[12, 18, 24]} intensity={1.4} color="#bfdcff" />
      <pointLight position={[0, centerY, 8]} intensity={0.45} color="#2f81f7" distance={60} />

      <polarGridHelper
        args={[Math.max(rows * Y_GAP, laneCount * X_GAP) * 0.8, 12, 6, 64, "#1b2735", "#141d2b"]}
        position={[0, -rows * Y_GAP - 2, 0]}
      />

      <FloatingGroup>
        {commits.map((c) => {
          const node = nodes.get(c.sha);
          if (!node) return null;
          return (
            <CommitMesh
              key={c.sha}
              commit={c}
              node={node}
              laneCount={laneCount}
              selected={selected === c.sha}
              onSelect={onSelect}
            />
          );
        })}

        {commits.flatMap((c) => {
          const childNode = nodes.get(c.sha);
          if (!childNode) return [];
          const from = nodePosition(childNode, laneCount);
          return c.parents
            .map((pSha) => ({ parent: nodes.get(pSha), pSha }))
            .filter((e) => e.parent && nodes.has(e.pSha))
            .map(({ parent, pSha }) => (
              <EdgeMesh
                key={`${c.sha}-${pSha}`}
                from={from}
                to={nodePosition(parent!, laneCount)}
                colorFrom={laneColor(childNode.lane)}
                colorTo={laneColor(parent!.lane)}
              />
            ));
        })}

        {[...headByBranch.entries()].map(([branch, sha]) => {
          const node = nodes.get(sha);
          if (!node) return null;
          return (
            <group key={branch}>
              <HeadRing node={node} laneCount={laneCount} />
              <BranchTag node={node} laneCount={laneCount} label={branch} />
            </group>
          );
        })}

        {prs.map((pr) => {
          const head = nodes.get(pr.head.sha);
          const base = nodes.get(pr.base.sha);
          if (!head || !base || head.row === base.row) return null;
          const from = nodePosition(head, laneCount);
          const to = nodePosition(base, laneCount);
          return (
            <group key={`pr-${pr.number}`}>
              <PRRibbon from={from} to={to} onClick={() => window.open(pr.html_url, "_blank")} />
              <Html
                position={new THREE.Vector3().lerpVectors(from, to, 0.5).add(new THREE.Vector3(0, 0, 3.1))}
                center
                distanceFactor={30}
                zIndexRange={[29, 10]}
              >
                <span
                  onClick={() => window.open(pr.html_url, "_blank")}
                  style={{
                    background: "rgba(219, 97, 162, 0.12)",
                    border: `1px solid ${PR_COLOR}`,
                    boxShadow: `0 0 12px ${PR_COLOR}55`,
                    color: "#ff9bce",
                    borderRadius: 999,
                    padding: "2px 10px",
                    fontSize: 12,
                    whiteSpace: "nowrap",
                    cursor: "pointer",
                    fontFamily: "ui-monospace, Menlo, monospace",
                  }}
                >
                  PR #{pr.number} — {pr.title}
                </span>
              </Html>
            </group>
          );
        })}

        <Sparkles count={90} scale={[laneCount * X_GAP + 8, rows * Y_GAP + 6, 8]} size={2.2} speed={0.25} color="#7ab8ff" opacity={0.35} />
      </FloatingGroup>

      <OrbitControls enableDamping dampingFactor={0.08} minDistance={5} maxDistance={140} />
    </Canvas>
  );
}
