import { useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, RoundedBox, useCursor } from "@react-three/drei";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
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

const LAYER_H = 2.2;
const NODE_GAP_X = 0.95;
const MAX_ENTRIES = 1200;
const MAX_CHILDREN = 60;
const MAX_PREVIEW_BYTES = 200_000;
const STEP_TEST = /\.(step|stp)$/i;
const SKIP_SEG = /^(node_modules|dist|build|out|coverage|\.cache|\.next|\.svelte-kit|__pycache__|\.venv|venv|vendor|target|\.idea)$/i;

const EDGE_COLOR = "#2f3d4f";
const EDGE_HOVER = "#79b8ff";

interface FlatEntry {
  path: string;
  type: string;
  size?: number;
}

interface TreeNode {
  name: string;
  path: string;
  kind: "dir" | "file" | "more" | "root";
  size?: number;
  children: TreeNode[];
}

interface PositionedNode {
  node: TreeNode;
  depth: number;
  x: number;
  parent: PositionedNode | null;
}

function buildTree(entries: FlatEntry[], truncatedByApi: boolean, repoName: string): {
  root: TreeNode;
  truncated: boolean;
  fileCount: number;
} {
  const skipped = entries.filter((e) => e.path.split("/").some((seg) => SKIP_SEG.test(seg)));
  const kept = entries.filter((e) => !e.path.split("/").some((seg) => SKIP_SEG.test(seg))).slice(0, MAX_ENTRIES);

  const root: TreeNode = { name: repoName, path: "", kind: "root", children: [] };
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

function layoutFileTree(root: TreeNode, expanded: Set<string>): PositionedNode[] {
  const xMap = new Map<string, number>();
  let slot = 0;

  const computeX = (n: TreeNode): number => {
    const isExpanded = n.kind === "dir" && expanded.has(n.path) && n.children.length > 0;
    if (isExpanded) {
      const xs = n.children.map(computeX);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2;
      xMap.set(n.path, x);
      return x;
    }
    const x = slot++ * NODE_GAP_X;
    xMap.set(n.path, x);
    return x;
  };

  if (root.children.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const c of root.children) {
      const x = computeX(c);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    xMap.set(root.path, (minX + maxX) / 2);
  } else {
    xMap.set(root.path, 0);
  }

  const positioned: PositionedNode[] = [];
  const walk = (n: TreeNode, depth: number, parent: PositionedNode | null) => {
    const p: PositionedNode = { node: n, depth, x: xMap.get(n.path) ?? 0, parent };
    positioned.push(p);
    if (n.kind === "dir" && expanded.has(n.path)) n.children.forEach((c) => walk(c, depth + 1, p));
  };
  walk(root, 0, null);
  return positioned;
}

function nodeColor(n: TreeNode): string {
  if (n.kind === "root") return "#e3b341";
  if (n.kind === "more") return "#8b949e";
  if (n.kind === "dir") return "#58a6ff";
  return n.size !== undefined && STEP_TEST.test(n.name) ? "#a371f7" : "#3fb950";
}

function FitCamera({ centerX, centerY, dist }: { centerX: number; centerY: number; dist: number }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null;

  useEffect(() => {
    camera.position.set(centerX, centerY, dist);
    camera.lookAt(centerX, centerY, 0);
    if (controls?.target) {
      controls.target.set(centerX, centerY, 0);
      controls.update?.();
    }
  }, [centerX, centerY, dist, camera, controls]);
  return null;
}

function HoverScale({ hovered, x, y, children }: {
  hovered: boolean;
  x: number;
  y: number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const target = hovered ? 1.22 : 1;
  useFrame((_, delta) => {
    if (!ref.current) return;
    const k = Math.min(1, target);
    const s = THREE.MathUtils.lerp(ref.current.scale.x, k, Math.min(1, delta * 12));
    ref.current.scale.setScalar(s);
  });
  return (
    <group ref={ref} position={[x, y, 0]}>
      {children}
    </group>
  );
}

function TreeNodeMesh({ p, hovered, setHovered, onToggleDir, onOpenFile, labelAll, expanded }: {
  p: PositionedNode;
  hovered: string | null;
  setHovered: (v: string | null) => void;
  onToggleDir: (path: string) => void;
  onOpenFile: (n: TreeNode) => void;
  labelAll: boolean;
  expanded: Set<string>;
}) {
  const { node } = p;
  const isStep = node.kind === "file" && STEP_TEST.test(node.name);
  const color = nodeColor(node);
  const isHovered = hovered === node.path;
  const isDirLike = node.kind === "dir" || node.kind === "root";
  const dirSize = node.kind === "root" ? 0.62 : 0.5;
  const fileRadius = node.kind === "more" ? 0.22 : 0.3;

  const label = (() => {
    if (node.kind === "dir" || node.kind === "root") {
      const isOpen = expanded.has(node.path) && node.children.length > 0;
      const count = node.kind === "dir" && !isOpen && node.children.length > 0 ? ` (${node.children.length})` : "";
      return `${isOpen ? "▾" : "▸"} ${node.name}${count}`;
    }
    if (node.kind === "more") return node.name;
    return isStep ? `◆ ${node.name}` : node.name;
  })();

  return (
    <HoverScale hovered={isHovered} x={p.x} y={-p.depth * LAYER_H}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 5) return;
          if (node.kind === "dir" || node.kind === "root") onToggleDir(node.path);
          else if (node.kind === "file") onOpenFile(node);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(node.path);
        }}
        onPointerOut={() => setHovered(null)}
      >
        {isDirLike ? (
          <RoundedBox args={[dirSize, dirSize, dirSize]} radius={0.11} smoothness={4} />
        ) : (
          <octahedronGeometry args={[fileRadius, 0]} />
        )}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isHovered ? 1 : 0.45}
          roughness={isDirLike ? 0.25 : 0.4}
          metalness={isDirLike ? 0.15 : 0}
          flatShading={!isDirLike}
        />
      </mesh>
      {(labelAll || isDirLike || isHovered) && (
        <Html center distanceFactor={20} zIndexRange={[30, 10]}>
          <span
            style={{
              whiteSpace: "nowrap",
              fontSize: node.kind === "root" ? 13 : isDirLike ? 11.5 : 10.5,
              fontWeight: isDirLike ? 700 : 400,
              fontFamily: "ui-monospace, Menlo, monospace",
              color,
              opacity: node.kind === "more" ? 0.85 : 1,
              background: isHovered ? "rgba(13, 17, 23, 0.92)" : "transparent",
              borderRadius: 4,
              padding: isHovered ? "1px 5px" : "1px 0",
              transition: "background 120ms ease",
              textShadow: "0 1px 3px #000",
              pointerEvents: "none",
            }}
          >
            {label}
          </span>
        </Html>
      )}
    </HoverScale>
  );
}

function TreeScene({ root, expanded, onToggleDir, onOpenFile }: {
  root: TreeNode;
  expanded: Set<string>;
  onToggleDir: (path: string) => void;
  onOpenFile: (n: TreeNode) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  useCursor(hovered !== null, "pointer");

  const positioned = useMemo(() => layoutFileTree(root, expanded), [root, expanded]);
  const labelAll = positioned.length <= 150;

  const { centerX, centerY, dist } = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let maxDepth = 0;
    for (const p of positioned) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.depth > maxDepth) maxDepth = p.depth;
    }
    const width = maxX === -Infinity ? 0 : maxX - minX;
    return {
      centerX: minX === Infinity ? 0 : (minX + maxX) / 2,
      centerY: -(maxDepth * LAYER_H) / 2,
      dist: Math.max(9, width * 0.72 + 6, maxDepth * 1.5 + 6),
    };
  }, [positioned]);

  const edges = useMemo(() => {
    const out: { key: string; points: [number, number, number][]; hot: boolean }[] = [];
    for (const p of positioned) {
      if (!p.parent) continue;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(p.parent.x, -p.parent.depth * LAYER_H, 0),
        new THREE.Vector3((p.parent.x + p.x) / 2, (-p.parent.depth * LAYER_H - p.depth * LAYER_H) / 2 + 0.3, 0.4),
        new THREE.Vector3(p.x, -p.depth * LAYER_H, 0)
      );
      out.push({
        key: `e-${p.node.path}-${p.parent.node.path}`,
        points: curve.getPoints(18).map((v) => [v.x, v.y, v.z]),
        hot: hovered === p.node.path || hovered === p.parent.node.path,
      });
    }
    return out;
  }, [positioned, hovered]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 10, 8]} intensity={1.15} />
      <pointLight position={[centerX, 2, 8]} intensity={0.5} color="#58a6ff" />
      <pointLight position={[centerX, centerY, 4]} intensity={0.25} color="#e3b341" />

      {edges.map((e) => (
        <Line
          key={e.key}
          points={e.points}
          color={e.hot ? EDGE_HOVER : EDGE_COLOR}
          lineWidth={e.hot ? 1.7 : 1}
          transparent
          opacity={e.hot ? 0.95 : 0.8}
        />
      ))}

      {positioned.map((p) => (
        <TreeNodeMesh
          key={p.node.path || "root"}
          p={p}
          hovered={hovered}
          setHovered={setHovered}
          onToggleDir={onToggleDir}
          onOpenFile={onOpenFile}
          labelAll={labelAll}
          expanded={expanded}
        />
      ))}

      <FitCamera centerX={centerX} centerY={centerY} dist={dist} />
      <OrbitControls makeDefault enableDamping enablePan minDistance={4} maxDistance={160} />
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

  const toggleDir = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const openFile = (n: TreeNode) => setFileReq(n);

  return (
    <Paper
      elevation={0}
      sx={{
        width: "100%",
        height: { xs: 440, md: 560 },
        display: "flex",
        flexDirection: "column",
        border: "1px solid #262d38",
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "rgba(13, 17, 23, 0.97)",
        backgroundImage: "none",
        boxShadow: "0 10px 32px rgba(0, 0, 0, 0.45)",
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
          background: "linear-gradient(180deg, rgba(88, 166, 255, 0.12), rgba(88, 166, 255, 0) 75%)",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 28,
            height: 28,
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
          <Typography
            variant="subtitle2"
            noWrap
            sx={{ fontWeight: 700, lineHeight: 1.2, fontFamily: "ui-monospace, Menlo, monospace", letterSpacing: 0.3 }}
          >
            {owner}/{repo}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {loading ? "chargement du dépôt…" : `arborescence 3D · ${fileCount} fichiers · branche ${branch || "défaut"}`}
          </Typography>
        </Box>
        {truncated && (
          <Tooltip title="Arborescence tronquée (dépôt volumineux) — répertoires techniques et excédent masqués">
            <Chip size="small" label="extrait" sx={{ bgcolor: "rgba(227, 179, 65, 0.08)", border: "1px solid rgba(227, 179, 65, 0.55)", color: "#e3b341", fontSize: 10, height: 20 }} />
          </Tooltip>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 0 }}>
          {error}
        </Alert>
      )}

      {loading && !error && (
        <Box
          sx={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: 1.5,
            background: "radial-gradient(900px 420px at 50% 30%, #0d1b2a 0%, #010409 65%)",
          }}
        >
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
            background: "radial-gradient(1000px 480px at 50% 32%, #0e1c2c 0%, #02060c 68%)",
          }}
        >
          <Canvas dpr={[1, 2]} camera={{ fov: 50, position: [0, 0, 12] }} gl={{ alpha: true, antialias: true }}>
            <TreeScene root={root} expanded={expanded} onToggleDir={toggleDir} onOpenFile={openFile} />
          </Canvas>
        </Box>
      )}

      {!loading && !error && (
        <Box
          sx={{
            display: "flex",
            gap: 1.25,
            alignItems: "center",
            px: 1.25,
            py: 0.7,
            borderTop: "1px solid #262d38",
            flexWrap: "wrap",
            background: "linear-gradient(0deg, rgba(88, 166, 255, 0.06), rgba(88, 166, 255, 0) 80%)",
          }}
        >
          {([
            ["dir", "dossier", "#58a6ff", "2px"],
            ["file", "fichier", "#3fb950", "50%"],
            ["step", ".step (3D)", "#a371f7", "50%"],
            ["root", "racine", "#e3b341", "2px"],
          ] as [string, string, string, string][]).map(([k, label, c, radius]) => (
            <Box key={k} component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
              <Box component="span" sx={{ width: 8, height: 8, borderRadius: radius, border: `1px solid ${c}`, background: `${c}55`, display: "inline-block" }} />
              <Typography variant="caption" color="text.secondary">{label}</Typography>
            </Box>
          ))}
          <Typography variant="caption" color="text.secondary" sx={{ ml: "auto", fontFamily: "ui-monospace, Menlo, monospace" }}>
            clic dossier : déplier · clic fichier : code · glisser : orbiter · molette : zoom
          </Typography>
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
              boxShadow: "0 18px 48px rgba(0, 0, 0, 0.55)",
            },
          },
        }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            py: 1.1,
            pl: 1.5,
            pr: 1,
            borderBottom: "1px solid #262d38",
            background: "linear-gradient(180deg, rgba(88, 166, 255, 0.1), rgba(88, 166, 255, 0) 80%)",
          }}
        >
          <Box component="span" sx={{ color: "#7ee787", fontFamily: "ui-monospace, Menlo, monospace" }}>◇</Box>
          <Typography component="span" variant="subtitle2" noWrap sx={{ fontWeight: 700, fontFamily: "ui-monospace, Menlo, monospace" }}>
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
