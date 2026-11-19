import { useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Sparkles, useCursor } from "@react-three/drei";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CloseIcon from "@mui/icons-material/Close";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import { gh, decodeBase64, encodePathSegments } from "../../api/github";
import { BINARY_EXT } from "../../api/github";
import type { ContentEntry } from "../../api/github";

const LAYER_H = 3.0;
const MAX_ENTRIES = 1200;
const MAX_CHILDREN = 60;
const MAX_PREVIEW_BYTES = 200_000;
const STEP_TEST = /\.(step|stp)$/i;
const SKIP_SEG = /^(node_modules|dist|build|out|coverage|\.cache|\.next|\.svelte-kit|__pycache__|\.venv|venv|vendor|target|\.idea)$/i;

const COLOR_ROOT = "#d29922";
const COLOR_DIR = "#58a6ff";
const COLOR_FILE = "#3fb950";
const COLOR_STEP = "#a371f7";
const COLOR_MORE = "#8b949e";

interface FlatEntry {
  path: string;
  type: string;
  size?: number;
}

interface TreeNode {
  name: string;
  path: string;
  kind: "dir" | "file" | "more";
  size?: number;
  children: TreeNode[];
}

type Vec3 = [number, number, number];

interface PositionedNode {
  node: TreeNode;
  depth: number;
  pos: Vec3;
  parent: PositionedNode | null;
}

function buildTree(entries: FlatEntry[], truncatedByApi: boolean, repoName: string): {
  root: TreeNode;
  truncated: boolean;
  fileCount: number;
} {
  const skipped = entries.filter((e) => e.path.split("/").some((seg) => SKIP_SEG.test(seg)));
  const kept = entries.filter((e) => !e.path.split("/").some((seg) => SKIP_SEG.test(seg))).slice(0, MAX_ENTRIES);

  const root: TreeNode = { name: repoName, path: "", kind: "dir", children: [] };
  const map = new Map<string, TreeNode>([["", root]]);

  for (const e of kept) {
    if (e.type === "commit") continue;
    const isDir = e.type === "tree";
    const node: TreeNode = {
      name: e.path.split("/").pop() ?? e.path,
      path: e.path,
      kind: isDir ? "dir" : "file",
      size: e.size,
      children: [],
    };
    map.set(e.path, node);
    const parentPath = e.path.includes("/") ? e.path.slice(0, e.path.lastIndexOf("/")) : "";
    const parent = map.get(parentPath);
    if (parent) parent.children.push(node);
  }

  const sortChildren = (n: TreeNode) => {
    if (n.children.length > 1) {
      n.children.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
        return a.name.localeCompare(b.name, "fr", { numeric: true });
      });
    }
    if (n.children.length > MAX_CHILDREN) {
      const extra = n.children.length - MAX_CHILDREN + 1;
      n.children = n.children.slice(0, MAX_CHILDREN - 1);
      n.children.push({ name: `… +${extra}`, path: `${n.path}/__more__${n.children.length}`, kind: "more", children: [] });
    }
    n.children.forEach(sortChildren);
  };
  sortChildren(root);

  const fileCount = entries.filter((e) => e.type === "blob").length;
  return { root, truncated: truncatedByApi || skipped.length > 0 || kept.length < entries.length, fileCount };
}

function layoutTree3D(root: TreeNode, expanded: Set<string>): PositionedNode[] {
  const positioned: PositionedNode[] = [];

  const place = (node: TreeNode, pos: Vec3, depth: number, parent: PositionedNode | null, phase: number) => {
    const entry: PositionedNode = { node, depth, pos, parent };
    positioned.push(entry);
    if (node.kind === "dir" && expanded.has(node.path) && node.children.length > 0) {
      const n = node.children.length;
      const radius = Math.min(22, Math.max(2.1, 0.58 * n));
      const levelY = pos[1] - LAYER_H;
      node.children.forEach((child, i) => {
        const angle = (i / n) * Math.PI * 2 + phase;
        const cpos: Vec3 = [
          pos[0] + radius * Math.cos(angle),
          levelY,
          pos[2] + radius * Math.sin(angle),
        ];
        place(child, cpos, depth + 1, entry, angle + Math.PI / (n + 1) + depth * 0.4);
      });
    }
  };

  place(root, [0, 0, 0], 0, null, 0);
  return positioned;
}

function nodeColor(n: TreeNode, isStep: boolean): string {
  if (n.kind === "more") return COLOR_MORE;
  if (n.kind === "dir") return COLOR_DIR;
  return isStep ? COLOR_STEP : COLOR_FILE;
}

function nodeShape(n: TreeNode): "icosahedron" | "sphere" | "octahedron" | "box" {
  if (n.kind === "dir") return "icosahedron";
  if (n.kind === "more") return "box";
  return n.path.endsWith(".step") || n.path.endsWith(".stp") ? "octahedron" : "sphere";
}

function nodeSize(n: TreeNode): number {
  if (n.path === "") return 0.95;
  return n.kind === "dir" ? 0.52 : n.kind === "more" ? 0.24 : 0.3;
}

function edgeCurve(a: Vec3, b: Vec3): [number, number, number][] {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const mid = va.clone().lerp(vb, 0.5);
  mid.y -= 0.25;
  mid.z += 0.45;
  const curve = new THREE.QuadraticBezierCurve3(va, mid, vb);
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const p = curve.getPoint(i / 10);
    pts.push([p.x, p.y, p.z]);
  }
  return pts;
}

function FitCamera({ center, dist }: { center: [number, number, number]; dist: number }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null;

  useEffect(() => {
    camera.position.set(center[0], center[1] + dist * 0.45, center[2] + dist);
    camera.lookAt(center[0], center[1], center[2]);
    if (controls?.target) {
      controls.target.set(center[0], center[1], center[2]);
      controls.update?.();
    }
  }, [center[0], center[1], center[2], dist, camera, controls]);
  return null;
}

const ARROW_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);

function KeyboardOrbit({ center }: { center: [number, number, number] }) {
  const pressed = useRef(new Set<string>());
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
    };
    const down = (e: KeyboardEvent) => {
      if (!isTyping(e) && ARROW_KEYS.has(e.key)) {
        pressed.current.add(e.key);
        e.preventDefault();
      }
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

  useFrame((_, delta) => {
    const keys = pressed.current;
    if (keys.size === 0 || !camera) return;
    const speed = 1.1 * delta;
    const centerV = new THREE.Vector3(center[0], center[1], center[2]);
    const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(centerV));
    if (keys.has("ArrowLeft")) sph.theta += speed;
    if (keys.has("ArrowRight")) sph.theta -= speed;
    if (keys.has("ArrowUp")) sph.phi -= speed;
    if (keys.has("ArrowDown")) sph.phi += speed;
    sph.phi = Math.max(0.12, Math.min(Math.PI - 0.12, sph.phi));
    camera.position.setFromSpherical(sph).add(centerV);
    camera.lookAt(centerV);
  });

  return null;
}

function TreeScene({ root, expanded, onToggleDir, onOpenFile }: {
  root: TreeNode;
  expanded: Set<string>;
  onToggleDir: (path: string) => void;
  onOpenFile: (n: TreeNode) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  useCursor(hovered !== null, "pointer");

  const positioned = useMemo(() => layoutTree3D(root, expanded), [root, expanded]);
  const labelAll = positioned.length <= 130;

  const { center, dist, sparkles } = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxDepth = 0;
    for (const p of positioned) {
      minX = Math.min(minX, p.pos[0]);
      maxX = Math.max(maxX, p.pos[0]);
      minZ = Math.min(minZ, p.pos[2]);
      maxZ = Math.max(maxZ, p.pos[2]);
      maxDepth = Math.max(maxDepth, p.depth);
    }
    if (minX === Infinity) { minX = -4; maxX = 4; minZ = -4; maxZ = 4; }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const cy = -(maxDepth * LAYER_H) / 2;
    const horizontal = Math.max(maxX - minX, maxZ - minZ);
    const d = Math.max(12, horizontal * 0.85 + 7, maxDepth * LAYER_H * 1.35 + 6);
    return {
      center: [cx, cy, cz] as [number, number, number],
      dist: d,
      sparkles: [Math.max(maxX - minX, 10), maxDepth * LAYER_H + 10, Math.max(maxZ - minZ, 10)] as [number, number, number],
    };
  }, [positioned]);

  return (
    <>
      <fog attach="fog" args={["#050b14", dist * 0.9, dist * 2.4]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 12, 8]} intensity={1.15} color="#cdd9ff" />
      <pointLight position={[0, 0, 9]} intensity={0.5} color="#58a6ff" />
      <pointLight position={[-8, -6, 4]} intensity={0.35} color="#a371f7" />

      <Sparkles count={140} scale={sparkles} size={2.2} speed={0.3} color="#4a7dd8" opacity={0.5} position={[center[0], center[1], center[2]]} />

      {positioned.map((p) => {
        const color = nodeColor(p.node, STEP_TEST.test(p.node.name));
        const isHovered = hovered === p.node.path;
        const shape = nodeShape(p.node);
        const size = nodeSize(p.node);
        const isRoot = p.node.path === "";

        const label = (() => {
          if (p.node.kind === "dir") {
            const isOpen = expanded.has(p.node.path) && p.node.children.length > 0;
            const count = !isOpen && p.node.children.length > 0 ? ` (${p.node.children.length})` : "";
            return `${isOpen ? "▾" : "▸"} ${p.node.name}${count}`;
          }
          if (p.node.kind === "more") return p.node.name;
          return STEP_TEST.test(p.node.name) ? `◆ ${p.node.name}` : p.node.name;
        })();

        return (
          <group
            key={p.node.path || "root"}
            position={p.pos}
            scale={isHovered ? 1.3 : 1}
          >
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 5) return;
                if (p.node.kind === "dir" && p.node.path !== "") onToggleDir(p.node.path);
                else if (p.node.kind === "file") onOpenFile(p.node);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHovered(p.node.path);
              }}
              onPointerOut={() => setHovered(null)}
            >
              {shape === "icosahedron" && <icosahedronGeometry args={[size, 0]} />}
              {shape === "sphere" && <sphereGeometry args={[size, 20, 20]} />}
              {shape === "octahedron" && <octahedronGeometry args={[size * 1.05]} />}
              {shape === "box" && <boxGeometry args={[size, size, size]} />}
              <meshStandardMaterial
                color={isRoot ? COLOR_ROOT : color}
                emissive={isRoot ? COLOR_ROOT : color}
                emissiveIntensity={isHovered ? 1.1 : p.node.kind === "dir" ? 0.55 : 0.35}
                metalness={p.node.kind === "dir" ? 0.35 : 0.15}
                roughness={0.32}
                flatShading={shape === "icosahedron" || shape === "octahedron"}
              />
            </mesh>

            {(labelAll || p.node.kind === "dir" || isHovered) && (
              <Html center distanceFactor={22} zIndexRange={[30, 10]} style={{ pointerEvents: "none", userSelect: "none" }}>
                <span
                  style={{
                    whiteSpace: "nowrap",
                    fontSize: p.node.kind === "dir" ? 11.5 : 10.5,
                    fontWeight: p.node.kind === "dir" ? 700 : 400,
                    fontFamily: "ui-monospace, Menlo, monospace",
                    color: isRoot ? COLOR_ROOT : color,
                    opacity: p.node.kind === "more" ? 0.8 : 1,
                    textShadow: "0 1px 4px #000",
                    pointerEvents: "none",
                  }}
                >
                  {label}
                </span>
              </Html>
            )}
          </group>
        );
      })}

      {positioned.map((p) =>
        p.parent ? (
          <Line
            key={`e-${p.node.path}-${p.parent.node.path}`}
            points={edgeCurve(p.parent.pos, p.pos)}
            color={hovered === p.node.path || hovered === p.parent.node.path ? "#7fb3ff" : "#31415a"}
            lineWidth={hovered === p.node.path || hovered === p.parent.node.path ? 1.8 : 1}
            transparent
            opacity={0.85}
          />
        ) : null
      )}

      <FitCamera center={center} dist={dist} />
      <KeyboardOrbit center={center} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        rotateSpeed={0.55}
        zoomSpeed={0.8}
        minDistance={2}
        maxDistance={90}
        autoRotate
        autoRotateSpeed={0.45}
      />
    </>
  );
}

export default function FileTree3D({ owner, repo, branch, navPath }: {
  owner: string;
  repo: string;
  branch: string;
  navPath: (p: string) => string;
}) {
  const [root, setRoot] = useState<TreeNode | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [fileCount, setFileCount] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set([""]));
  const [goAll, setGoAll] = useState(false);
  const [goExpanded, setGoExpanded] = useState<Set<string>>(new Set([""]));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [fileReq, setFileReq] = useState<TreeNode | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRoot(null);
    setExpanded(new Set([""]));
    gh<{ tree: FlatEntry[]; truncated: boolean }>(
      `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch || "HEAD")}?recursive=1`
    )
      .then((data) => {
        if (cancelled) return;
        const built = buildTree(data.tree, data.truncated, repo);
        setRoot(built.root);
        setTruncated(built.truncated);
        setFileCount(built.fileCount);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Chargement de l'arborescence impossible"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [owner, repo, branch]);

  useEffect(() => {
    if (!fileReq) return;
    let cancelled = false;
    setFileLoading(true);
    setFileError(null);
    setFileContent(null);
    if ((fileReq.size ?? 0) > MAX_PREVIEW_BYTES) {
      setFileContent("(fichier volumineux — ouvrez la vue complète pour le lire ou le télécharger)");
      setFileLoading(false);
      return;
    }
    gh<ContentEntry>(
      `/repos/${owner}/${repo}/contents/${encodePathSegments(fileReq.path)}${branch ? `?ref=${branch}` : ""}`
    )
      .then((data) => {
        if (cancelled) return;
        setFileContent(
          BINARY_EXT.test(data.name)
            ? "(fichier binaire — ouvrez la vue complète pour le télécharger)"
            : decodeBase64(data.content ?? "")
        );
      })
      .catch((e) => !cancelled && setFileError(e instanceof Error ? e.message : "Lecture impossible"))
      .finally(() => !cancelled && setFileLoading(false));
    return () => {
      cancelled = true;
    };
  }, [fileReq, owner, repo, branch]);

  const allDirs = useMemo(() => {
    const dirs = new Set<string>([""]);
    const walk = (n: TreeNode) => {
      if (n.kind === "dir") dirs.add(n.path);
      n.children.forEach(walk);
    };
    if (root) walk(root);
    return dirs;
  }, [root]);

  useEffect(() => {
    if (goAll) setGoExpanded(new Set(allDirs));
  }, [goAll, allDirs]);

  const toggleDir = (path: string) => {
    if (goAll) {
      setGoExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(path)) next.delete(path);
        else next.add(path);
        return next;
      });
      return;
    }
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const openFile = (n: TreeNode) => setFileReq(n);

  const goView = useMemo(() => {
    if (!goAll || !root) return null;
    const copy = (n: TreeNode): TreeNode => ({
      ...n,
      children: n.children.filter((c) => c.kind === "dir").map((c) => copy(c)),
    });
    return { tree: copy(root), expanded: goExpanded };
  }, [goAll, root, goExpanded]);

  const sceneRoot = goView?.tree ?? root;
  const sceneExpanded = goAll ? goExpanded : expanded;

  return (
    <Paper
      elevation={0}
      sx={{
        width: "100%",
        height: { xs: 440, md: 540 },
        display: "flex",
        flexDirection: "column",
        border: "1px solid #262d38",
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "rgba(8, 12, 20, 0.98)",
        backgroundImage: "none",
        boxShadow: "0 14px 40px rgba(0, 0, 0, 0.5)",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.25,
          py: 0.9,
          borderBottom: "1px solid #262d38",
          background: "linear-gradient(90deg, rgba(88, 166, 255, 0.14), rgba(163, 113, 247, 0.1) 60%, rgba(210, 153, 34, 0.06))",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 27,
            height: 27,
            borderRadius: 1,
            flexShrink: 0,
            bgcolor: "rgba(88, 166, 255, 0.14)",
            border: "1px solid rgba(88, 166, 255, 0.45)",
            color: "#58a6ff",
          }}
        >
          <AccountTreeIcon fontSize="small" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Arborescence 3D
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {loading ? "chargement…" : `${fileCount} fichiers · branche ${branch || "défaut"}`}
          </Typography>
        </Box>
        {truncated && (
          <Chip size="small" label="extrait" sx={{ bgcolor: "#161b22", border: "1px solid #30363d", color: "text.secondary", fontSize: 10, height: 20 }} />
        )}
        <Button
          size="small"
          disableElevation
          variant={goAll ? "contained" : "outlined"}
          onClick={() => setGoAll((v) => !v)}
          aria-pressed={goAll}
          sx={{
            minWidth: 0,
            px: 1.2,
            height: 24,
            fontSize: 11,
            fontWeight: 700,
            fontFamily: "ui-monospace, Menlo, monospace",
            lineHeight: 1,
            color: goAll ? "#050b14" : "#58a6ff",
            borderColor: "#58a6ff",
            bgcolor: goAll ? "#58a6ff" : "transparent",
            "&:hover": {
              borderColor: "#79b8ff",
              color: goAll ? "#050b14" : "#79b8ff",
              bgcolor: goAll ? "#79b8ff" : "rgba(88, 166, 255, 0.12)",
            },
          }}
        >
          Go-
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 0 }}>
          {error}
        </Alert>
      )}

      {loading && !error && (
        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 1.5 }}>
          <CircularProgress size={26} />
          <Typography variant="body2" color="text.secondary">
            Construction de l'arborescence 3D…
          </Typography>
        </Box>
      )}

      {!loading && !error && root && (
        <Box
          sx={{
            flex: 1,
            position: "relative",
            minHeight: 0,
            background: "radial-gradient(ellipse at 50% 30%, #0a1322 0%, #050b14 55%, #010409 100%)",
          }}
        >
          <Canvas dpr={[1, 2]} camera={{ fov: 50, position: [0, 0, 14] }}>
            <color attach="background" args={["#050b14"]} />
            {sceneRoot && (
              <TreeScene root={sceneRoot} expanded={sceneExpanded} onToggleDir={toggleDir} onOpenFile={openFile} />
            )}
          </Canvas>
          <Typography
            variant="caption"
            sx={{ position: "absolute", left: 10, bottom: 8, color: "text.secondary", pointerEvents: "none" }}
          >
            {goAll
              ? "Go- actif : dossiers seuls, tout déplié · clic dossier : replier / déplier"
              : "clic dossier : déployer · clic fichier : aperçu · glisser : orbiter · molette : zoom · flèches : orbiter · rotation auto"}
          </Typography>
          <Box sx={{ position: "absolute", right: 10, top: 8, display: "flex", gap: 1, pointerEvents: "none" }}>
            {[
              ["racine", COLOR_ROOT],
              ["dossier", COLOR_DIR],
              ["fichier", COLOR_FILE],
              [".step", COLOR_STEP],
            ].map(([label, color]) => (
              <Box key={label} component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                <Box
                  component="span"
                  sx={{ width: 8, height: 8, borderRadius: "2px", background: color, display: "inline-block", boxShadow: `0 0 6px ${color}` }}
                />
                <Typography variant="caption" color="text.secondary">{label}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      <Dialog
        open={!!fileReq}
        onClose={() => setFileReq(null)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              bgcolor: "#0d1117",
              color: "#e6edf3",
              border: "1px solid #30363d",
              borderRadius: 2,
              backgroundImage: "none",
            },
          },
        }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1, py: 1.1, borderBottom: "1px solid #262d38" }}>
          <Box component="span" sx={{ color: "#7ee787", fontFamily: "ui-monospace, Menlo, monospace" }}>◇</Box>
          <Typography component="span" variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
            {fileReq?.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
            {fileReq?.path}
          </Typography>
          <Tooltip title="Vue complète du fichier">
            <IconButton
              size="small"
              component={RouterLink}
              to={fileReq ? navPath(fileReq.path) : "#"}
              onClick={() => setFileReq(null)}
              aria-label="Vue complète"
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <IconButton size="small" onClick={() => setFileReq(null)} aria-label="Fermer">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: "#010409", p: 0 }}>
          {fileLoading && (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={22} />
            </Box>
          )}
          {!fileLoading && fileError && (
            <Alert severity="error" sx={{ borderRadius: 0 }}>
              {fileError}
            </Alert>
          )}
          {!fileLoading && !fileError && fileContent !== null && (
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 1.5,
                fontFamily: "ui-monospace, Menlo, monospace",
                fontSize: 12,
                lineHeight: 1.55,
                color: "#c9d1d9",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                maxHeight: "52vh",
                overflow: "auto",
              }}
            >
              {fileContent || "(fichier vide)"}
            </Box>
          )}
        </DialogContent>
      </Dialog>
    </Paper>
  );
}
