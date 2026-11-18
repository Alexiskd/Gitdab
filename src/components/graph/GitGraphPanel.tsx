import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import Tooltip from "@mui/material/Tooltip";
import Link from "@mui/material/Link";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import CloseIcon from "@mui/icons-material/Close";
import ViewInArIcon from "@mui/icons-material/ViewInAr";
import FaceIcon from "@mui/icons-material/Face";
import FaceOutlinedIcon from "@mui/icons-material/FaceOutlined";
import KeyboardIcon from "@mui/icons-material/Keyboard";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import CenterFocusStrongIcon from "@mui/icons-material/CenterFocusStrong";
import GraphScene, { computeLayout, loadGraphData, GRAPH_MODES } from "./GraphScene";
import type { GraphApi, GraphMode, ParsedCommit } from "./GraphScene";
import type { PullItem } from "../../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#d29922", "#f778ba", "#a371f7", "#39c5cf", "#ff9532", "#79c0ff"];

const laneColor = (lane: number) => LANE_COLORS[lane % LANE_COLORS.length];

function HoldButton({ tooltip, icon, onHold, onRelease, ariaLabel }: {
  tooltip: string;
  icon: ReactNode;
  onHold: () => void;
  onRelease: () => void;
  ariaLabel: string;
}) {
  const timer = useRef<number | null>(null);

  const start = useCallback(() => {
    onHold();
    timer.current = window.setInterval(onHold, 120);
  }, [onHold]);

  const stop = useCallback(() => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
    onRelease();
  }, [onRelease]);

  useEffect(() => () => {
    if (timer.current !== null) window.clearInterval(timer.current);
  }, []);

  return (
    <Tooltip title={tooltip} placement="left">
      <IconButton
        size="small"
        aria-label={ariaLabel}
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        sx={{
          bgcolor: "rgba(6, 12, 20, 0.85)",
          border: "1px solid #30363d",
          backdropFilter: "blur(4px)",
          "&:hover": { bgcolor: "rgba(22, 27, 34, 0.95)" },
        }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  );
}

export default function GitGraphPanel({ owner, repo, defaultBranch, onClose }: {
  owner: string;
  repo: string;
  defaultBranch: string;
  onClose: () => void;
}) {
  const [commits, setCommits] = useState<ParsedCommit[] | null>(null);
  const [headByBranch, setHeadByBranch] = useState<Map<string, string>>(new Map());
  const [branchInfos, setBranchInfos] = useState<{ name: string; isDefault: boolean; shas: string[] }[]>([]);
  const [prs, setPrs] = useState<PullItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<GraphMode>("tree");
  const [showAvatars, setShowAvatars] = useState(true);
  const [modeMenuAnchor, setModeMenuAnchor] = useState<null | HTMLElement>(null);
  const apiRef = useRef<GraphApi | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadGraphData(owner, repo, defaultBranch)
      .then(({ commits, headByBranch, prs, branchInfos }) => {
        if (cancelled) return;
        setCommits(commits);
        setHeadByBranch(headByBranch);
        setPrs(prs);
        setBranchInfos(branchInfos);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur de chargement"));
    return () => { cancelled = true; };
  }, [owner, repo, defaultBranch]);

  const layout = useMemo(() => (commits ? computeLayout(commits) : null), [commits]);
  const selectedCommit = selected && commits ? commits.find((c) => c.sha === selected) ?? null : null;
  const currentModeLabel = GRAPH_MODES.find((m) => m.id === mode)?.label ?? mode;

  return (
    <Paper
      elevation={16}
      sx={{
        position: "fixed",
        top: 65,
        right: 14,
        zIndex: 1200,
        width: 500,
        maxWidth: "calc(100vw - 28px)",
        height: "min(52vh, 520px)",
        minHeight: 380,
        display: "flex",
        flexDirection: "column",
        border: "1px solid #30363d",
        overflow: "hidden",
        backdropFilter: "blur(8px)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, px: 1.5, py: 1, borderBottom: "1px solid #30363d" }}>
        <Box component="span" sx={{ color: "success.main", fontSize: 18, lineHeight: 1 }}>⑂</Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Graphe Git 3D
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {owner}/{repo} · {commits?.length ?? "…"} commits · {headByBranch.size} branches · {prs.length} PRs
          </Typography>
        </Box>

        <Tooltip title={`Afficher les utilisateurs (avatars) : ${showAvatars ? "activé" : "désactivé"}`}>
          <IconButton size="small" onClick={() => setShowAvatars((v) => !v)} color={showAvatars ? "success" : "default"}>
            {showAvatars ? <FaceIcon fontSize="small" /> : <FaceOutlinedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>

        <Tooltip title="Forme 3D du graphe · ← ↑ → ↓ : orbiter autour du graphe · Home : recentrer">
          <IconButton size="small" onClick={(e) => setModeMenuAnchor(e.currentTarget)} aria-haspopup="true">
            <KeyboardIcon fontSize="small" sx={{ mr: -0.75 }} />
            <ViewInArIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Menu
          anchorEl={modeMenuAnchor}
          open={modeMenuAnchor !== null}
          onClose={() => setModeMenuAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          {GRAPH_MODES.map((m) => (
            <MenuItem
              key={m.id}
              selected={m.id === mode}
              onClick={() => {
                setMode(m.id);
                setModeMenuAnchor(null);
              }}
            >
              <ListItemIcon sx={{ minWidth: 30 }}>
                <ViewInArIcon fontSize="small" sx={{ opacity: m.id === mode ? 1 : 0.45 }} />
              </ListItemIcon>
              {m.label}
            </MenuItem>
          ))}
        </Menu>

        <IconButton size="small" onClick={onClose} aria-label="Fermer le graphe">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 0 }}>
          {error}
        </Alert>
      )}

      {!error && (!commits || !layout) && (
        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 2 }}>
          <CircularProgress size={28} />
          <Typography color="text.secondary">Construction du graphe…</Typography>
        </Box>
      )}

      {!error && commits && layout && commits.length === 0 && (
        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Typography color="text.secondary">Dépôt vide — rien à afficher en 3D.</Typography>
        </Box>
      )}

      {!error && commits && layout && commits.length > 0 && (
        <Box sx={{ flex: 1, position: "relative", minHeight: 0 }}>
          <GraphScene
            commits={commits}
            layout={layout}
            headByBranch={headByBranch}
            prs={prs}
            branchInfos={branchInfos}
            defaultBranch={defaultBranch}
            mode={mode}
            showAvatars={showAvatars}
            selected={selected}
            onSelect={setSelected}
            apiRef={apiRef}
          />
          <Box
            sx={{
              position: "absolute",
              left: 10,
              top: 10,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              pointerEvents: "none",
            }}
          >
            <Chip
              size="small"
              label={`${prs.length} PR${prs.length > 1 ? "s" : ""} ouverte${prs.length > 1 ? "s" : ""}`}
              sx={{
                bgcolor: "rgba(219,97,162,0.15)",
                color: "#ff9bce",
                border: "1px solid #db61a2",
                fontFamily: "monospace",
                fontSize: 11,
                width: "fit-content",
              }}
            />
            <Chip
              size="small"
              label="★ branche principale"
              sx={{
                bgcolor: "rgba(227,179,65,0.1)",
                color: "#e3b341",
                border: "1px solid #e3b341",
                fontFamily: "monospace",
                fontSize: 11,
                width: "fit-content",
              }}
            />
          </Box>

          <Box
            sx={{
              position: "absolute",
              right: 10,
              bottom: 10,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
            }}
          >
            <HoldButton
              tooltip="Zoom avant (clic maintenu : zoom continu)"
              ariaLabel="Zoom avant"
              icon={<ZoomInIcon fontSize="small" />}
              onHold={() => apiRef.current?.zoom(0.88)}
              onRelease={() => {}}
            />
            <HoldButton
              tooltip="Zoom arrière (clic maintenu : zoom continu)"
              ariaLabel="Zoom arrière"
              icon={<ZoomOutIcon fontSize="small" />}
              onHold={() => apiRef.current?.zoom(1.14)}
              onRelease={() => {}}
            />
            <Tooltip title="Recentrer la vue" placement="left">
              <IconButton
                size="small"
                aria-label="Recentrer"
                onClick={() => apiRef.current?.reset()}
                sx={{
                  bgcolor: "rgba(6, 12, 20, 0.85)",
                  border: "1px solid #30363d",
                  backdropFilter: "blur(4px)",
                  "&:hover": { bgcolor: "rgba(22, 27, 34, 0.95)" },
                }}
              >
                <CenterFocusStrongIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      )}

      {selectedCommit && (
        <Box sx={{ borderTop: "1px solid #30363d", px: 1.5, py: 1.25, bgcolor: "rgba(1, 4, 9, 0.85)" }}>
          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
            {selectedCommit.authorAvatar && (
              <Box
                component="img"
                src={selectedCommit.authorAvatar}
                alt={selectedCommit.author}
                sx={{ width: 30, height: 30, borderRadius: "50%", mt: 0.25, flexShrink: 0 }}
              />
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: "break-word", mb: 0.5 }}>
                {selectedCommit.message}
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Chip
                  size="small"
                  label={selectedCommit.sha.slice(0, 7)}
                  sx={{ bgcolor: "#161b22", border: "1px solid #30363d", color: "text.secondary", fontFamily: "monospace" }}
                />
                <Typography variant="caption" color="text.secondary">
                  {selectedCommit.author}
                  {selectedCommit.date && ` · ${new Date(selectedCommit.date).toLocaleString("fr-FR")}`}
                </Typography>
              </Box>
            </Box>
            <Link
              href={`https://github.com/${owner}/${repo}/commit/${selectedCommit.sha}`}
              target="_blank"
              rel="noreferrer"
              underline="hover"
              sx={{ fontSize: 12, whiteSpace: "nowrap", mt: 0.5 }}
            >
              GitHub ↗
            </Link>
          </Box>
        </Box>
      )}

      <Box sx={{ px: 1.5, py: 0.75, display: "flex", gap: 1, overflowX: "auto", flexShrink: 0 }}>
        {[...headByBranch.entries()].map(([branch, sha]) => {
          const node = layout?.nodes.get(sha);
          const isDefault = branch === defaultBranch;
          return (
            <Chip
              key={branch}
              size="small"
              label={`${isDefault ? "★ " : ""}${branch}`}
              sx={{
                bgcolor: isDefault ? "rgba(227,179,65,0.08)" : "transparent",
                border: `1px solid ${isDefault ? "#e3b341" : laneColor(node?.lane ?? 0)}`,
                color: isDefault ? "#e3b341" : laneColor(node?.lane ?? 0),
                fontWeight: isDefault ? 700 : 400,
                fontFamily: "monospace",
                fontSize: 11,
                flexShrink: 0,
                "& .MuiChip-label": { px: 0.5 },
              }}
            />
          );
        })}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ px: 1.5, pb: 0.75, flexShrink: 0 }}>
        vue : {currentModeLabel} · ← ↑ → ↓ orbiter autour du graphe · Home recentrer · molette : zoom
      </Typography>
    </Paper>
  );
}
