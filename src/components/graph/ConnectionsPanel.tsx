import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import HubIcon from "@mui/icons-material/Hub";
import RefreshIcon from "@mui/icons-material/Refresh";
import CodeIcon from "@mui/icons-material/Code";
import ViewQuiltIcon from "@mui/icons-material/ViewQuilt";
import CheckIcon from "@mui/icons-material/Check";
import PictureInPictureAltIcon from "@mui/icons-material/PictureInPictureAlt";
import SplitscreenIcon from "@mui/icons-material/Splitscreen";
import WebAssetIcon from "@mui/icons-material/WebAsset";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import { analyzeConnections } from "../../api/connections";
import type { ConnAnalysis, ConnKind, ConnNode } from "../../api/connections";
import { getAiKey, getAiProvider } from "../../api/ai";

const KIND_COLOR: Record<ConnKind, string> = {
  frontend: "#58a6ff",
  backend: "#3fb950",
  internal: "#39c5cf",
  external: "#ff9532",
};

export type GraphLayout = "mini_inline" | "dock" | "overlay" | "grand";

const GRAPH_LAYOUTS: { id: GraphLayout; label: string; icon: ReactNode }[] = [
  { id: "mini_inline", label: "Mini — à côté du titre", icon: <PictureInPictureAltIcon fontSize="small" /> },
  { id: "dock", label: "Colonne latérale (dock)", icon: <SplitscreenIcon fontSize="small" /> },
  { id: "overlay", label: "Overlay flottant", icon: <WebAssetIcon fontSize="small" /> },
  { id: "grand", label: "Grand plein écran", icon: <FullscreenIcon fontSize="small" /> },
];

const GROUP_CENTER: Record<ConnKind, [number, number, number]> = {
  frontend: [0, 2.6, 0],
  backend: [0, -2.6, 0],
  internal: [-3.6, 0, 0],
  external: [3.6, 0, 0],
};

function placeNodes(nodes: ConnNode[]): Map<string, THREE.Vector3> {
  const byKind = new Map<ConnKind, ConnNode[]>();
  for (const n of nodes) {
    const arr = byKind.get(n.kind) ?? [];
    arr.push(n);
    byKind.set(n.kind, arr);
  }
  const positions = new Map<string, THREE.Vector3>();
  for (const [kind, list] of byKind) {
    const [cx, cy, cz] = GROUP_CENTER[kind];
    const count = list.length;
    list.forEach((n, i) => {
      if (count === 1 && (kind === "frontend" || kind === "backend")) {
        positions.set(n.id, new THREE.Vector3(cx, cy, cz));
        return;
      }
      const radius = kind === "frontend" || kind === "backend" ? 0.9 : Math.min(0.75 + count * 0.14, 2.6);
      const angle = (i / count) * Math.PI * 2 + (kind === "internal" ? Math.PI / 2 : 0);
      positions.set(
        n.id,
        new THREE.Vector3(
          cx + (kind === "internal" ? -1 : kind === "external" ? 1 : 0) * radius * Math.cos(angle) + (kind === "frontend" || kind === "backend" ? radius * Math.cos(angle) : 0),
          cy + (kind === "frontend" || kind === "backend" ? 0 : radius * Math.sin(angle) * 0.8),
          cz + radius * Math.sin(angle) * 0.6
        )
      );
    });
  }
  return positions;
}

function ConnNodeMesh({ node, position, onFocus }: { node: ConnNode; position: THREE.Vector3; onFocus: (n: ConnNode | null) => void }) {
  return (
    <group position={position}>
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          onFocus(node);
        }}
        onPointerOut={() => onFocus(null)}
      >
        <sphereGeometry args={[node.kind === "frontend" || node.kind === "backend" ? 0.42 : 0.28, 24, 24]} />
        <meshStandardMaterial color={KIND_COLOR[node.kind]} emissive={KIND_COLOR[node.kind]} emissiveIntensity={0.5} roughness={0.35} />
      </mesh>
      <Html center distanceFactor={16} zIndexRange={[29, 15]}>
        <span
          style={{
            whiteSpace: "nowrap",
            fontSize: 10.5,
            fontFamily: "ui-monospace, Menlo, monospace",
            color: KIND_COLOR[node.kind],
            textShadow: "0 1px 2px #000",
            pointerEvents: "none",
          }}
        >
          {node.label}
        </span>
      </Html>
    </group>
  );
}

function ConnScene({ analysis, onFocus }: { analysis: ConnAnalysis; onFocus: (n: ConnNode | null) => void }) {
  const positions = useMemo(() => placeNodes(analysis.nodes), [analysis]);
  const edges = useMemo(
    () =>
      analysis.edges
        .map(({ from, to }) => {
          const a = positions.get(from);
          const b = positions.get(to);
          if (!a || !b) return null;
          const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
          mid.y += 0.35;
          mid.z += 0.9;
          return { from, to, points: [a, mid, b] as [THREE.Vector3, THREE.Vector3, THREE.Vector3] };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null),
    [analysis, positions]
  );

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[5, 8, 6]} intensity={1.1} />
      <pointLight position={[0, 0, 6]} intensity={0.4} color="#58a6ff" />
      {edges.map((e) => (
        <Line
          key={`${e.from}->${e.to}`}
          points={[e.points[0].toArray(), e.points[1].toArray(), e.points[2].toArray()]}
          color="#4a7aa8"
          lineWidth={1.1}
          transparent
          opacity={0.7}
        />
      ))}
      {analysis.nodes.map((n) => (
        <ConnNodeMesh key={n.id} node={n} position={positions.get(n.id)!} onFocus={onFocus} />
      ))}
      <OrbitControls makeDefault enableDamping autoRotate autoRotateSpeed={0.7} minDistance={4} maxDistance={40} />
    </>
  );
}

export default function ConnectionsPanel({ owner, repo, branch, defaultBranch, layout = "dock", onLayoutChange }: {
  owner: string;
  repo: string;
  branch: string;
  defaultBranch: string;
  layout?: GraphLayout;
  onLayoutChange?: (l: GraphLayout) => void;
}) {
  const [analysis, setAnalysis] = useState<ConnAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [useAi, setUseAi] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [focused, setFocused] = useState<ConnNode | null>(null);
  const [layoutMenuAnchor, setLayoutMenuAnchor] = useState<null | HTMLElement>(null);
  const [showCode, setShowCode] = useState(false);

  const hasGeneratedCode = !!analysis?.generatedCode;

  const aiAvailable = !!getAiKey() && !!getAiProvider();
  const effectiveBranch = branch || defaultBranch;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    analyzeConnections(owner, repo, effectiveBranch, useAi)
      .then((a) => !cancelled && setAnalysis(a))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Analyse impossible"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [owner, repo, effectiveBranch, useAi, refreshTick]);

  const extCount = analysis?.nodes.filter((n) => n.kind === "external").length ?? 0;
  const intCount = analysis?.nodes.filter((n) => n.kind === "internal").length ?? 0;

  return (
    <Paper
      elevation={0}
      sx={{
        width: "100%",
        height: layout === "dock" ? 380 : "100%",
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
          py: 0.75,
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
            color: "primary.main",
          }}
        >
          <HubIcon fontSize="small" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Connexions API
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {analysis
              ? `${analysis.projectType} · ${analysis.language} · ${intCount} internes · ${extCount} externes`
              : "…"}
          </Typography>
        </Box>
        <Tooltip
          title={
            aiAvailable
              ? "Analyse via l'IA (clé ia enregistrée) : types de projet, langage, connexions internes/externes"
              : "Nécessite une clé IA — enregistrez-la via l'icône ✨ dans l'en-tête"
          }
        >
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={useAi && aiAvailable}
                disabled={!aiAvailable}
                onChange={(e) => setUseAi(e.target.checked)}
              />
            }
            label={<Typography variant="caption">IA</Typography>}
            sx={{ mr: 0.5, ml: 0 }}
          />
        </Tooltip>
        <Tooltip title="Relancer l'analyse">
          <IconButton size="small" onClick={() => setRefreshTick((t) => t + 1)} aria-label="Relancer l'analyse">
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Mode d'affichage du graphe">
          <IconButton
            size="small"
            onClick={(e) => setLayoutMenuAnchor(e.currentTarget)}
            aria-label="Mode d'affichage du graphe"
          >
            <ViewQuiltIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Menu
          anchorEl={layoutMenuAnchor}
          open={layoutMenuAnchor !== null}
          onClose={() => setLayoutMenuAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          {GRAPH_LAYOUTS.map((l) => (
            <MenuItem
              key={l.id}
              selected={l.id === layout}
              onClick={() => {
                setLayoutMenuAnchor(null);
                onLayoutChange?.(l.id);
              }}
            >
              <ListItemIcon>{l.icon}</ListItemIcon>
              <ListItemText primary={l.label} slotProps={{ primary: { variant: "body2" } }} />
              {l.id === layout && <CheckIcon fontSize="small" sx={{ ml: 1 }} />}
            </MenuItem>
          ))}
        </Menu>
        <Tooltip
          title={
            hasGeneratedCode
              ? "Verdict de l'IA — voir le code JavaScript du graphe généré"
              : "Code généré : disponible après une analyse IA (activez le bouton IA)"
          }
        >
          <span>
            <IconButton
              size="small"
              disabled={!hasGeneratedCode}
              onClick={() => setShowCode((v) => !v)}
              color={showCode && hasGeneratedCode ? "primary" : "default"}
              aria-label="Voir le code généré par l'IA"
            >
              <CodeIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Box>

      {analysis?.frameworks.length ? (
        <Box sx={{ display: "flex", gap: 0.5, px: 1.25, pt: 0.75, flexWrap: "wrap" }}>
          {analysis.frameworks.slice(0, 6).map((f) => (
            <Chip key={f} size="small" label={f} sx={{ bgcolor: "#161b22", border: "1px solid #30363d", fontSize: 11, height: 20 }} />
          ))}
          {analysis.usedAi && (
            <Chip size="small" label="analyse IA" color="warning" variant="outlined" sx={{ fontSize: 11, height: 20 }} />
          )}
        </Box>
      ) : null}

      {error && (
        <Alert severity="error" sx={{ borderRadius: 0 }}>
          {error}
        </Alert>
      )}

      {loading && !error && (
        <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.5 }}>
          <CircularProgress size={26} />
          <Typography variant="body2" color="text.secondary">
            {useAi && aiAvailable ? "Analyse IA du projet…" : "Analyse du dépôt (React / Nest / backend / appels externes)…"}
          </Typography>
        </Box>
      )}

      {!loading && !error && analysis && analysis.nodes.length > 0 && showCode && hasGeneratedCode && (
        <Box sx={{ flex: 1, minHeight: 0, bgcolor: "#010409", overflow: "auto" }}>
          <Typography
            variant="caption"
            sx={{
              position: "sticky",
              top: 0,
              display: "block",
              px: 1.25,
              py: 0.5,
              bgcolor: "#010409",
              borderBottom: "1px solid #262d38",
              color: "text.secondary",
              zIndex: 2,
              fontFamily: "ui-monospace, Menlo, monospace",
            }}
          >
            verdict de l'IA — code JavaScript généré{analysis.usedAi ? "" : " (invalide, repli analyse locale)"}
          </Typography>
          <Box
            component="pre"
            sx={{
              m: 0,
              px: 1.5,
              py: 1,
              fontFamily: "ui-monospace, Menlo, monospace",
              fontSize: 11.5,
              lineHeight: 1.55,
              color: "#7ee787",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {analysis.generatedCode}
          </Box>
        </Box>
      )}

      {!loading && !error && analysis && analysis.nodes.length > 0 && !(showCode && hasGeneratedCode) && (
        <Box sx={{ flex: 1, position: "relative", minHeight: 0, bgcolor: "#02060c" }}>
          <Canvas dpr={[1, 2]} camera={{ fov: 50, position: [0, 0, 11] }}>
            <color attach="background" args={["#02060c"]} />
            <ConnScene analysis={analysis} onFocus={setFocused} />
          </Canvas>
          {focused && (
            <Typography
              variant="caption"
              sx={{ position: "absolute", left: 10, top: 8, color: KIND_COLOR[focused.kind], pointerEvents: "none" }}
            >
              {focused.label} — {focused.kind === "internal" ? "connexion interne" : focused.kind === "external" ? "connexion externe" : "composant"}
              {focused.detail ? ` (${focused.detail})` : ""}
            </Typography>
          )}
        </Box>
      )}

      {!loading && !error && analysis && analysis.nodes.length === 0 && (
        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", px: 2 }}>
          <Typography color="text.secondary" variant="body2" sx={{ textAlign: "center" }}>
            Aucun appel réseau détecté dans les fichiers analysés.
          </Typography>
        </Box>
      )}

      {!loading && !error && (
        <Box sx={{ display: "flex", gap: 1, alignItems: "center", px: 1.25, py: 0.6, borderTop: "1px solid #262d38", flexWrap: "wrap" }}>
          {([
            ["frontend", "frontend app"],
            ["backend", "backend"],
            ["internal", "connexions internes"],
            ["external", "API externes"],
          ] as [ConnKind, string][]).map(([kind, label]) => (
            <Box key={kind} component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
              <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", background: KIND_COLOR[kind], display: "inline-block" }} />
              <Typography variant="caption" color="text.secondary">{label}</Typography>
            </Box>
          ))}
          {analysis?.warning && (
            <Typography variant="caption" color="warning.main" sx={{ ml: "auto" }}>
              {analysis.warning.slice(0, 90)}
            </Typography>
          )}
        </Box>
      )}
    </Paper>
  );
}
