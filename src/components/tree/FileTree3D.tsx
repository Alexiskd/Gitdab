import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, useCursor } from "@react-three/drei";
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

function nodeColor(n: TreeNode, isStep: boolean): string {
  if (n.kind === "more") return "#8b949e";
  if (n.kind === "dir") return "#58a6ff";
  return isStep ? "#a371f7" : "#3fb950";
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
  const color = nodeColor(node, isStep);
  const size = node.kind === "dir" ? 0.52 : node.kind === "more" ? 0.26 : 0.34;
  const isHovered = hovered === node.path;
  const depthColor = color;

  const label = (() => {
    if (node.kind === "dir") {
      const isOpen = expanded.has(node.path) && node.children.length > 0;
      const count = !isOpen && node.children.length > 0 ? ` (${node.children.length})` : "";
      return `${isOpen ? "▾" : "▸"} ${node.name}${count}`;
    }
    if (node.kind === "more") return node.name;
    return isStep ? `◆ ${node.name}` : node.name;
  })();

  return (
    <group position={[p.x, -p.depth * LAYER_H, 0]}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 5) return;
          if (node.kind === "dir" && node.path !== "") onToggleDir(node.path);
          else if (node.kind === "file") onOpenFile(node);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(node.path);
        }}
        onPointerOut={() => setHovered(null)}
      >
        {node.kind === "dir" ? (
          <boxGeometry args={[size, size, size]} />
        ) : (
          <octahedronGeometry args={[size * 0.9]} />
        )}
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isHovered ? 0.95 : 0.4} roughness={0.4} />
      </mesh>
      {(labelAll || node.kind === "dir" || isHovered) && (
        <Html
          center
          distanceFactor={20}
          zIndexRange={[30, 10]}
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          <span
            style={{
              whiteSpace: "nowrap",
              fontSize: node.kind === "dir" ? 11.5 : 10.5,
              fontWeight: node.kind === "dir" ? 700 : 400,
              fontFamily: "ui-monospace, Menlo, monospace",
              color: depthColor,
              opacity: node.kind === "more" ? 0.8 : 1,
              textShadow: "0 1px 3px #000",
              pointerEvents: "none",
            }}
          >
            {label}
          </span>
        </Html>
      )}
    </group>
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

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 10, 8]} intensity={1.1} />
      <pointLight position={[0, 0, 8]} intensity={0.35} color="#58a6ff" />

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

      {positioned.map((p) =>
        p.parent ? (
          <Line
            key={`e-${p.node.path}-${p.parent.node.path}`}
            points={[
              [p.parent.x, -p.parent.depth * LAYER_H, 0],
              [p.x, -p.depth * LAYER_H, 0],
            ]}
            color={hovered === p.node.path || hovered === p.parent.node.path ? "#6ea8ff" : "#3d4b5c"}
            lineWidth={hovered === p.node.path || hovered === p.parent.node.path ? 1.6 : 1}
            transparent
            opacity={0.85}
          />
        ) : null
      )}

      <FitCamera centerX={centerX} centerY={centerY} dist={dist} />
      <OrbitControls makeDefault enableDamping enablePan />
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
        height: { xs: 440, md: 540 },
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
          background: "linear-gradient(180deg, rgba(88, 166, 255, 0.1), rgba(88, 166, 255, 0) 70%)",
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
        <Box sx={{ flex: 1, position: "relative", minHeight: 0, bgcolor: "#02060c" }}>
          <Canvas dpr={[1, 2]} camera={{ fov: 50, position: [0, 0, 12] }}>
            <color attach="background" args={["#02060c"]} />
            <TreeScene root={root} expanded={expanded} onToggleDir={toggleDir} onOpenFile={openFile} />
          </Canvas>
          <Typography
            variant="caption"
            sx={{ position: "absolute", left: 10, bottom: 8, color: "text.secondary", pointerEvents: "none" }}
          >
            clic dossier : développer · clic fichier : code · glisser : orbiter · molette : zoom
          </Typography>
          <Box sx={{ position: "absolute", right: 10, top: 8, display: "flex", gap: 1, pointerEvents: "none" }}>
            {[
              ["dir", "dossier"],
              ["file", "fichier"],
              ["step", ".step"],
            ].map(([k, label]) => (
              <Box key={k} component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                <Box
                  component="span"
                  sx={{ width: 8, height: 8, borderRadius: k === "dir" ? "2px" : "50%", background: k === "dir" ? "#58a6ff" : k === "file" ? "#3fb950" : "#a371f7", display: "inline-block" }}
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
