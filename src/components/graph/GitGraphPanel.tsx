import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import CircularProgress from "@mui/material/CircularProgress";
import CloseIcon from "@mui/icons-material/Close";
import Alert from "@mui/material/Alert";
import GraphScene, { computeLayout, loadGraphData } from "./GraphScene";
import type { ParsedCommit } from "./GraphScene";
import type { PullItem } from "../../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#d29922", "#f778ba", "#a371f7", "#39c5cf", "#ff9532", "#79c0ff"];

const laneColor = (lane: number) => LANE_COLORS[lane % LANE_COLORS.length];

export default function GitGraphPanel({ owner, repo, defaultBranch, onClose }: {
  owner: string;
  repo: string;
  defaultBranch: string;
  onClose: () => void;
}) {
  const [commits, setCommits] = useState<ParsedCommit[] | null>(null);
  const [headByBranch, setHeadByBranch] = useState<Map<string, string>>(new Map());
  const [prs, setPrs] = useState<PullItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadGraphData(owner, repo, defaultBranch)
      .then(({ commits, headByBranch, prs }) => {
        if (cancelled) return;
        setCommits(commits);
        setHeadByBranch(headByBranch);
        setPrs(prs);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur de chargement"));
    return () => { cancelled = true; };
  }, [owner, repo, defaultBranch]);

  const layout = useMemo(() => (commits ? computeLayout(commits) : null), [commits]);
  const selectedCommit = selected && commits ? commits.find((c) => c.sha === selected) ?? null : null;

  return (
    <Paper
      elevation={12}
      sx={{
        position: "fixed",
        top: 64,
        left: 16,
        zIndex: 1200,
        width: 430,
        maxWidth: "calc(100vw - 32px)",
        height: "56vh",
        minHeight: 380,
        display: "flex",
        flexDirection: "column",
        border: "1px solid #30363d",
        overflow: "hidden",
        backdropFilter: "blur(8px)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, borderBottom: "1px solid #30363d" }}>
        <Box component="span" sx={{ color: "success.main", fontSize: 18 }}>⑂</Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Graphe Git 3D
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {owner}/{repo} · {commits?.length ?? "…"} commits · {headByBranch.size} branches · {prs.length} PRs
          </Typography>
        </Box>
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
        <Box sx={{ flex: 1, position: "relative" }}>
          <GraphScene
            commits={commits}
            layout={layout}
            headByBranch={headByBranch}
            prs={prs}
            selected={selected}
            onSelect={setSelected}
          />
          <Box
            sx={{
              position: "absolute",
              right: 10,
              top: 10,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              alignItems: "flex-end",
              pointerEvents: "none",
            }}
          >
            <Chip
              size="small"
              label={`${prs.length} PR${prs.length > 1 ? "s" : ""} ouverte${prs.length > 1 ? "s" : ""}`}
              sx={{ bgcolor: "rgba(219,97,162,0.15)", color: "#ff9bce", border: "1px solid #db61a2", fontFamily: "monospace" }}
            />
            {prs.length === 0 && (
              <Typography variant="caption" sx={{ color: "text.secondary", bgcolor: "rgba(13,17,23,0.8)", px: 1, borderRadius: 2 }}>
                aucune PR ouverte
              </Typography>
            )}
          </Box>
        </Box>
      )}

      {selectedCommit && (
        <Box sx={{ borderTop: "1px solid #30363d", px: 1.5, py: 1.25, bgcolor: "rgba(1, 4, 9, 0.85)" }}>
          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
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

      <Divider />
      <Box sx={{ px: 1.5, py: 0.75, display: "flex", gap: 1.25, overflowX: "auto", flexShrink: 0 }}>
        {[...headByBranch.entries()].map(([branch, sha]) => (
          <Chip
            key={branch}
            size="small"
            label={branch}
            sx={{
              bgcolor: "transparent",
              border: `1px solid ${laneColor(layout?.nodes.get(sha)?.lane ?? 0)}`,
              color: laneColor(layout?.nodes.get(sha)?.lane ?? 0),
              fontFamily: "monospace",
              fontSize: 11,
              flexShrink: 0,
              "& .MuiChip-label": { px: 0.5 },
            }}
          />
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ px: 1.5, pb: 0.75, flexShrink: 0 }}>
        glisser : orbiter · molette : zoom · clic sur un nœud : détails
      </Typography>
    </Paper>
  );
}
