import { useEffect, useMemo, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import type { CommitListResponse, Branch, BranchListResponse, PullListResponse, PullItem } from "../../api/github";
import { gh } from "../../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#d29922", "#f778ba", "#a371f7", "#39c5cf", "#ff9532", "#79c0ff"];
const PR_COLOR = "#db61a2";
const TRUNK_COLOR = "#e3b341";
export const MAX_BRANCHES = 8;
export const MAX_COMMITS_PER_BRANCH = 80;
const X_GAP = 1.7;
const Y_GAP = 1.15;

export const GRAPH_MODES = [
  { id: "tree", label: "Arbre git" },
  { id: "helix", label: "Hélice temporelle" },
  { id: "constellation", label: "Constellation" },
  { id: "clusters", label: "Éclaté par branche" },
] as const;
export type GraphMode = (typeof GRAPH_MODES)[number]["id"];

export interface ParsedCommit {
  sha: string;
  message: string;
  author: string;
  authorAvatar?: string;
  date: string;
  parents: string[];
}

export interface GraphNode {
  sha: string;
  lane: number;
  row: number;
}

export interface BranchInfo {
  name: string;
  isDefault: boolean;
  shas: string[];
}

export interface GraphApi {
  zoom: (factor: number) => void;
  reset: () => void;
}

export function computeLayout(commits: ParsedCommit[]): {
  nodes: Map<string, GraphNode>;
  laneCount: number;
} {
  const laneSlots: (string | null)[] = [];
  let laneCount = 0;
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

    placed.add(c.sha);
    nodes.set(c.sha, { sha: c.sha, lane, row });
  });

  return { nodes, laneCount };
}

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
            authorAvatar: c.author?.avatar_url,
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
      branchInfos: ordered.map((b, i) => ({
        name: b.name,
        isDefault: i === 0,
        shas: lists[i].map((c) => c.sha),
      })) as BranchInfo[],
    };
  })();
}

const laneColor = (lane: number) => LANE_COLORS[lane % LANE_COLORS.length];

export function computePositions(
  commits: ParsedCommit[],
  layout: { nodes: Map<string, GraphNode>; laneCount: number },
  branchInfos: BranchInfo[],
  mode: GraphMode
): Map<string, THREE.Vector3> {
  const { nodes, laneCount } = layout;
  const positions = new Map<string, THREE.Vector3>();
  const n = commits.length;

  if (mode === "tree") {
    commits.forEach((c) => {
      const node = nodes.get(c.sha);
      if (!node) return;
      const x = (node.lane - (laneCount - 1) / 2) * X_GAP;
      const y = -node.row * Y_GAP;
      const z = node.row % 2 === 0 ? 0.45 : -0.45;
      positions.set(c.sha, new THREE.Vector3(x, y, z));
    });
  } else if (mode === "helix") {
    commits.forEach((c) => {
      const node = nodes.get(c.sha);
      if (!node) return;
      const t = n > 1 ? node.row / (n - 1) : 0;
      const angle = t * Math.PI * 7;
      const radius = 4 + t * 13;
      positions.set(c.sha, new THREE.Vector3(Math.cos(angle) * radius, -t * n * 0.34, Math.sin(angle) * radius));
    });
  } else if (mode === "constellation") {
    const phi = Math.PI * (3 - Math.sqrt(5));
    const R = Math.max(9, Math.sqrt(n) * 1.6);
    commits.forEach((c, i) => {
      const yy = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - yy * yy));
      const theta = phi * i;
      positions.set(c.sha, new THREE.Vector3(Math.cos(theta) * r * R, yy * R, Math.sin(theta) * r * R));
    });
  } else {
    const nb = Math.max(1, branchInfos.length);
    const R = Math.max(11, nb * 2.6);
    const branchOf = new Map<string, number>();
    branchInfos.forEach((b, i) => {
      b.shas.forEach((sha) => {
        if (!branchOf.has(sha)) branchOf.set(sha, i);
      });
    });
    const rowByBranch = new Map<number, number>();
    commits.forEach((c) => {
      const b = branchOf.get(c.sha);
      if (b === undefined) {
        positions.set(c.sha, new THREE.Vector3(0, -positions.size * Y_GAP, 0));
        return;
      }
      const row = rowByBranch.get(b) ?? 0;
      rowByBranch.set(b, row + 1);
      const angle = (b / nb) * Math.PI * 2;
      const jitter = row % 2 === 0 ? 0.5 : -0.5;
      positions.set(c.sha, new THREE.Vector3(Math.cos(angle) * R + jitter, -row * Y_GAP, Math.sin(angle) * R));
    });
  }

  return positions;
}

function ApiBridge({ apiRef, centerY, camZ }: {
  apiRef: RefObject<GraphApi | null>;
  centerY: number;
  camZ: number;
}) {
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const camera = useThree((st) => st.camera);
  const latest = useRef({ centerY, camZ });
  latest.current = { centerY, camZ };

  useEffect(() => {
    if (!controls) return;
    apiRef.current = {
      zoom: (factor: number) => {
        const target = controls.target;
        const offset = camera.position.clone().sub(target).multiplyScalar(factor);
        offset.setLength(Math.min(200, Math.max(5, offset.length())));
        camera.position.copy(target).add(offset);
        controls.update();
      },
      reset: () => {
        camera.position.set(0, latest.current.centerY, latest.current.camZ);
        controls.target.set(0, latest.current.centerY, 0);
        controls.update();
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [controls, camera, apiRef]);

  return null;
}

function KeyOrbit({ centerY, camZ }: { centerY: number; camZ: number }) {
  const pressed = useRef(new Set<string>());

  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
    };
    const down = (e: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(e.key)) return;
      if (isTyping(e)) return;
      pressed.current.add(e.key);
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => pressed.current.delete(e.key);
    const clear = () => pressed.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);

  useFrame((state, delta) => {
    const controls = state.controls as unknown as { target: THREE.Vector3; update(): void } | null;
    if (!controls?.target) return;
    const speed = 1.15 * delta;
    if (pressed.current.has("Home")) {
      state.camera.position.set(0, centerY, camZ);
      controls.target.set(0, centerY, 0);
      controls.update();
      return;
    }
    const turn = (pressed.current.has("ArrowLeft") ? 1 : 0) - (pressed.current.has("ArrowRight") ? 1 : 0);
    const pitch = (pressed.current.has("ArrowDown") ? 1 : 0) - (pressed.current.has("ArrowUp") ? 1 : 0);
    if (!turn && !pitch) return;
    const target = controls.target;
    const offset = state.camera.position.clone().sub(target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += turn * speed;
    sph.phi = Math.min(Math.PI - 0.12, Math.max(0.12, sph.phi + pitch * speed));
    sph.makeSafe();
    offset.setFromSpherical(sph);
    state.camera.position.copy(target).add(offset);
    state.camera.lookAt(target);
    controls.update();
  });

  return null;
}

function FloatingGroup({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = Math.sin(clock.getElapsedTime() * 0.5) * 0.18;
  });
  return <group ref={ref}>{children}</group>;
}

function CommitMesh({ commit, node, position, selected, onSelect }: {
  commit: ParsedCommit;
  node: GraphNode;
  position: THREE.Vector3;
  selected: boolean;
  onSelect: (sha: string) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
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
    >
      <sphereGeometry args={[0.2 + Math.max(0, commit.parents.length - 1) * 0.09, 24, 24]} />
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

function EdgeMesh({ from, to, colorFrom, colorTo, bold }: {
  from: THREE.Vector3;
  to: THREE.Vector3;
  colorFrom: string;
  colorTo: string;
  bold?: boolean;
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

  return <Line points={points} vertexColors={vertexColors} lineWidth={bold ? 3.2 : 1.6} transparent opacity={bold ? 1 : 0.85} />;
}

function TrunkSpline({ shas, positions }: {
  shas: string[];
  positions: Map<string, THREE.Vector3>;
}) {
  const curve = useMemo(() => {
    const pts = shas.map((s) => positions.get(s)).filter((p): p is THREE.Vector3 => !!p);
    if (pts.length < 2) return null;
    return new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
  }, [shas, positions]);

  if (!curve) return null;
  return (
    <mesh>
      <tubeGeometry args={[curve, Math.min(shas.length * 4, 500), 0.075, 10, false]} />
      <meshBasicMaterial color={TRUNK_COLOR} transparent opacity={0.3} />
    </mesh>
  );
}

function HeadRing({ position, color, double }: { position: THREE.Vector3; color: string; double?: boolean }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() * 0.8;
    if (ringRef.current) ringRef.current.rotation.z = t;
    if (ring2Ref.current) ring2Ref.current.rotation.z = -t * 0.6;
  });
  return (
    <group position={position}>
      <mesh ref={ringRef}>
        <torusGeometry args={[0.38, 0.035, 12, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} />
      </mesh>
      {double && (
        <mesh ref={ring2Ref}>
          <torusGeometry args={[0.56, 0.02, 12, 44]} />
          <meshBasicMaterial color={TRUNK_COLOR} transparent opacity={0.9} />
        </mesh>
      )}
    </group>
  );
}

function NodeTag({ position, label, color, isDefault }: { position: THREE.Vector3; label: string; color: string; isDefault?: boolean }) {
  return (
    <Html position={position} center distanceFactor={26} zIndexRange={[30, 12]}>
      <span
        style={{
          background: "rgba(2, 6, 12, 0.9)",
          border: `1px solid ${color}`,
          boxShadow: `0 0 14px ${color}66${isDefault ? `, 0 0 26px ${TRUNK_COLOR}44` : ""}`,
          color,
          borderRadius: 999,
          padding: isDefault ? "3px 12px" : "2px 10px",
          fontSize: isDefault ? 13 : 12,
          fontWeight: isDefault ? 800 : 600,
          whiteSpace: "nowrap",
          fontFamily: "ui-monospace, Menlo, monospace",
        }}
      >
        {isDefault ? "★ " : ""}
        {label}
        {isDefault ? " · défaut" : ""}
      </span>
    </Html>
  );
}

function AvatarBubble({ position, avatarUrl, name, color, onClick }: {
  position: THREE.Vector3;
  avatarUrl: string;
  name: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <Html position={position} center distanceFactor={22} zIndexRange={[28, 12]}>
      <img
        src={avatarUrl}
        alt={name}
        title={name}
        loading="lazy"
        onClick={onClick}
        style={{
          width: 30,
          height: 30,
          borderRadius: "50%",
          border: `2px solid ${color}`,
          boxShadow: `0 0 10px ${color}55`,
          display: "block",
          background: "#0d1117",
          cursor: "pointer",
        }}
      />
    </Html>
  );
}

function PRRibbon({ from, to, onClick }: { from: THREE.Vector3; to: THREE.Vector3; onClick: () => void }) {
  const tubeRef = useRef<THREE.Mesh>(null);
  const curve = useMemo(() => {
    const start = from.clone().add(new THREE.Vector3(0, 0, 1.6));
    const end = to.clone();
    const mid = new THREE.Vector3().lerpVectors(start, end, 0.5);
    mid.z += 1.4;
    return new THREE.CatmullRomCurve3([start, mid, end]);
  }, [from, to]);

  useFrame(({ clock }) => {
    if (tubeRef.current) {
      const mat = tubeRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + Math.sin(clock.getElapsedTime() * 2.2) * 0.18;
    }
  });

  return (
    <mesh ref={tubeRef} onClick={onClick}>
      <tubeGeometry args={[curve, 40, 0.06, 8, false]} />
      <meshBasicMaterial color={PR_COLOR} transparent opacity={0.5} />
    </mesh>
  );
}

export default function GraphScene({ commits, layout, headByBranch, prs, branchInfos, defaultBranch, mode, showAvatars, showCommits, showPRs, showLabels, selected, onSelect, apiRef }: {
  commits: ParsedCommit[];
  layout: { nodes: Map<string, GraphNode>; laneCount: number };
  headByBranch: Map<string, string>;
  prs: PullItem[];
  branchInfos: BranchInfo[];
  defaultBranch: string;
  mode: GraphMode;
  showAvatars: boolean;
  showCommits: boolean;
  showPRs: boolean;
  showLabels: boolean;
  selected: string | null;
  onSelect: (sha: string | null) => void;
  apiRef?: RefObject<GraphApi | null>;
}) {
  const positions = useMemo(
    () => computePositions(commits, layout, branchInfos, mode),
    [commits, layout, branchInfos, mode]
  );

  const trunkShas = useMemo(() => {
    const def = branchInfos.find((b) => b.name === defaultBranch);
    return def?.shas ?? [];
  }, [branchInfos, defaultBranch]);

  const isTrunkEdge = (childSha: string, parentSha: string) =>
    trunkShas.includes(childSha) && trunkShas.includes(parentSha);

  const mergeShas = useMemo(() => {
    const set = new Set<string>();
    commits.forEach((c) => {
      if (c.parents.length > 1) set.add(c.sha);
    });
    return set;
  }, [commits]);

  const stats = useMemo(() => {
    let center = new THREE.Vector3();
    positions.forEach((p) => center.add(p));
    if (positions.size > 0) center.multiplyScalar(1 / positions.size);
    let radius = 10;
    positions.forEach((p) => {
      radius = Math.max(radius, p.distanceTo(center));
    });
    return { center, radius };
  }, [positions]);

  const camZ = Math.max(15, stats.radius * 2.05);

  return (
    <Canvas
      camera={{ position: [0, stats.center.y, camZ], fov: 50 }}
      dpr={[1, 2]}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={["#02060c"]} />
      <fog attach="fog" args={["#02060c", Math.min(camZ + 25, 70), Math.max(120, camZ * 2.4)]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[12, 18, 24]} intensity={1.4} color="#bfdcff" />
      <pointLight position={[0, stats.center.y, 10]} intensity={0.5} color="#2f81f7" distance={70} />

      {mode === "tree" && (
        <polarGridHelper
          args={[Math.max(stats.radius * 0.9, 12), 12, 6, 64, "#1b2735", "#141d2b"]}
          position={[0, -commits.length * Y_GAP - 3, 0]}
        />
      )}

      {apiRef && <ApiBridge apiRef={apiRef} centerY={stats.center.y} camZ={Math.max(15, stats.radius * 2.05)} />}
      <KeyOrbit centerY={stats.center.y} camZ={camZ} />
      <FloatingGroup>
        {showCommits && commits.map((c) => {
          const node = layout.nodes.get(c.sha);
          const pos = positions.get(c.sha);
          if (!node || !pos) return null;
          return (
            <CommitMesh
              key={c.sha}
              commit={c}
              node={node}
              position={pos}
              selected={selected === c.sha}
              onSelect={onSelect}
            />
          );
        })}

        {showCommits && commits.flatMap((c) => {
          const childNode = layout.nodes.get(c.sha);
          const childPos = positions.get(c.sha);
          if (!childNode || !childPos) return [];
          return c.parents
            .map((pSha) => ({ parent: layout.nodes.get(pSha), parentPos: positions.get(pSha), pSha }))
            .filter((e) => e.parent && e.parentPos)
            .map(({ parent, parentPos, pSha }) => (
              <EdgeMesh
                key={`${c.sha}-${pSha}`}
                from={childPos.clone()}
                to={parentPos!.clone()}
                colorFrom={laneColor(childNode.lane)}
                colorTo={laneColor(parent!.lane)}
                bold={mode === "tree" && isTrunkEdge(c.sha, pSha)}
              />
            ));
        })}

        {showCommits && mode === "tree" && <TrunkSpline shas={trunkShas} positions={positions} />}

        {[...headByBranch.entries()].map(([branch, sha]) => {
          const node = layout.nodes.get(sha);
          const pos = positions.get(sha);
          if (!node || !pos) return null;
          const isDefault = branch === defaultBranch;
          const color = isDefault ? TRUNK_COLOR : laneColor(node.lane);
          return (
            <group key={branch}>
              {showCommits && <HeadRing position={pos} color={color} double={isDefault} />}
              {showLabels && (
                <NodeTag
                  position={pos.clone().add(new THREE.Vector3(0, 0.6, 0))}
                  label={branch}
                  color={color}
                  isDefault={isDefault}
                />
              )}
            </group>
          );
        })}

        {showAvatars &&
          commits.map((c) => {
            const node = layout.nodes.get(c.sha);
            const pos = positions.get(c.sha);
            if (!node || !pos || !c.authorAvatar) return null;
            const highlighted = node.row < 8 || mergeShas.has(c.sha) || headByBranch.has(c.sha);
            if (!highlighted) return null;
            const isTrunkTip = c.sha === trunkShas[0];
            const color = isTrunkTip ? TRUNK_COLOR : laneColor(node.lane);
            return (
              <AvatarBubble
                key={`av-${c.sha}`}
                position={pos.clone().add(new THREE.Vector3(0, 0.42, 0))}
                avatarUrl={c.authorAvatar}
                name={c.author}
                color={color}
                onClick={() => onSelect(c.sha)}
              />
            );
          })}

        {showPRs && prs.map((pr) => {
          const headPos = positions.get(pr.head.sha);
          const basePos = positions.get(pr.base.sha);
          if (!headPos || !basePos) return null;
          return (
            <group key={`pr-${pr.number}`}>
              <PRRibbon from={headPos} to={basePos} onClick={() => window.open(pr.html_url, "_blank")} />
              <Html
                position={new THREE.Vector3().lerpVectors(headPos, basePos, 0.5).add(new THREE.Vector3(0, 0, 3.2))}
                center
                distanceFactor={30}
                zIndexRange={[29, 14]}
              >
                <span
                  onClick={() => window.open(pr.html_url, "_blank")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    background: "rgba(219, 97, 162, 0.13)",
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
                  {pr.user?.avatar_url && (
                    <img src={pr.user.avatar_url} alt={pr.user.login} style={{ width: 16, height: 16, borderRadius: "50%" }} />
                  )}
                  {`#${pr.number} ${pr.title}`}
                </span>
              </Html>
            </group>
          );
        })}

        <Sparkles
          count={90}
          scale={[stats.radius * 2.2, stats.radius * 2.2, stats.radius]}
          position={stats.center.toArray()}
          size={2.2}
          speed={0.25}
          color="#7ab8ff"
          opacity={0.35}
        />
      </FloatingGroup>

      <OrbitControls
        key={mode}
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={200}
        target={[0, stats.center.y, 0]}
        makeDefault
      />
    </Canvas>
  );
}
