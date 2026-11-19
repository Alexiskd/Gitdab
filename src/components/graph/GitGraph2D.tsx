import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { gh, timeAgo } from "../../api/github";
import type { CommitItem } from "../../api/github";

const LANE_COLORS = ["#58a6ff", "#3fb950", "#a371f7", "#f778ba", "#ff9532", "#39c5cf", "#d29922"];

const MERGE_RE = /^Merge pull request #(\d+) from (\S+)/;

function firstLine(msg: string): string {
  return msg.split("\n")[0] ?? msg;
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

interface GraphNode {
  sha: string;
  msg: string;
  author: string;
  date: string;
  parents: string[];
  lane: number;
  prNumber?: number;
  kind: "commit" | "merge";
}

function layoutGraph(commits: CommitItem[]): GraphNode[] {
  const nodes: GraphNode[] = [];
  const laneOf = new Map<string, number>();

  for (let i = commits.length - 1; i >= 0; i--) {
    const c = commits[i];
    const parents = c.parents.map((p) => p.sha);
    const lane = nodes.length === 0 ? 0 : laneOf.get(parents[0]) ?? 0;
    if (!laneOf.has(c.sha)) {
      const isMerge = parents.length > 1;
      laneOf.set(c.sha, isMerge ? Math.max(...[...laneOf.values()], 0) + 1 : lane);
      nodes.push({
        sha: c.sha,
        msg: firstLine(c.commit.message),
        author: c.commit.author?.name ?? c.commit.committer?.name ?? "?",
        date: c.commit.author?.date ?? c.commit.committer?.date ?? "",
        parents,
        lane: laneOf.get(c.sha)!,
        prNumber: c.commit.message.match(MERGE_RE)?.[1] ? Number(c.commit.message.match(MERGE_RE)![1]) : undefined,
        kind: isMerge ? "merge" : "commit",
      });
      if (!isMerge) {
        for (const p of parents) {
          if (!laneOf.has(p)) laneOf.set(p, lane);
        }
      }
    }
  }
  return nodes;
}

export default function GitGraph2D({ owner, repo, branch }: {
  owner: string;
  repo: string;
  branch: string;
}) {
  const [commits, setCommits] = useState<CommitItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<GraphNode | null>(null);

  useEffect(() => {
    let cancelled = false;
    gh<CommitItem[]>(`/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch || "main")}&per_page=100`)
      .then((data) => !cancelled && setCommits(data))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => {
      cancelled = true;
    };
  }, [owner, repo, branch]);

  const nodes = useMemo(() => (commits ? layoutGraph(commits) : null), [commits]);

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!nodes) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement du graphe…</div>;

  const width = 900;
  const laneGap = 26;
  const padX = 18;
  const padY = 18;
  const maxLane = nodes.reduce((m, n) => Math.max(m, n.lane), 0);
  const graphH = padY * 2 + (maxLane + 1) * laneGap;
  const t0 = nodes.length ? new Date(nodes[nodes.length - 1].date).getTime() : Date.now();
  const t1 = nodes.length ? new Date(nodes[0].date).getTime() : t0;
  const span = Math.max(t1 - t0, 60_000);
  const labelPad = 120;
  const x0 = padX;
  const x1 = width - labelPad;
  const spanX = Math.max(x1 - x0, 1);

  const xOf = (n: GraphNode) => {
    const t = new Date(n.date).getTime();
    return x0 + ((t - t0) / span) * spanX;
  };
  const yOf = (n: GraphNode) => padY + n.lane * laneGap;

  return (
    <Box sx={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative" }}>
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        <svg viewBox={`0 0 ${width} ${graphH}`} style={{ width, height: graphH, display: "block" }} role="img" aria-label="Graphe des commits">
        {nodes.map((n) => {
          const x = xOf(n);
          const y = yOf(n);
          const color = LANE_COLORS[n.lane % LANE_COLORS.length];
          return (
            <g key={n.sha}>
              {n.parents.map((p) => {
                const parent = nodes.find((m) => m.sha === p);
                if (!parent) return null;
                const px = xOf(parent);
                const py = yOf(parent);
                const bend = Math.max((x - px) / 2, 14);
                return (
                  <path
                    key={`${n.sha}->${p}`}
                    d={`M ${x} ${y} C ${x - bend} ${y}, ${px + bend} ${py}, ${px} ${py}`}
                    stroke={color}
                    strokeWidth={1.6}
                    fill="none"
                    opacity={hovered && (hovered.sha === n.sha || hovered.sha === p) ? 1 : 0.55}
                  />
                );
              })}
              <circle
                cx={x}
                cy={y}
                r={n.kind === "merge" ? 5.5 : 4.5}
                fill={color}
                stroke={hovered?.sha === n.sha ? "#e6edf3" : "rgba(0,0,0,0.55)"}
                strokeWidth={hovered?.sha === n.sha ? 2 : 1}
                onMouseEnter={() => setHovered(n)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: "pointer" }}
              />
              <text
                x={x + 8}
                y={y + 3.5}
                fontSize={10.5}
                fill={hovered?.sha === n.sha ? "#e6edf3" : "#8b949e"}
                fontFamily="ui-monospace, Menlo, monospace"
              >
                {n.prNumber ? `#${n.prNumber}` : shortSha(n.sha)}
              </text>
            </g>
          );
        })}
      </svg>
      </Box>

      {hovered && (
        <Box
          sx={{
            position: "absolute",
            left: 12,
            bottom: 10,
            right: 12,
            bgcolor: "rgba(13, 17, 23, 0.96)",
            border: "1px solid #30363d",
            borderRadius: 1.5,
            px: 1.25,
            py: 0.9,
            pointerEvents: "none",
          }}
        >
          <Typography component="span" variant="caption" sx={{ fontFamily: "ui-monospace, Menlo, monospace", color: "#58a6ff", mr: 1 }}>
            {hovered.prNumber ? `PR #${hovered.prNumber}` : shortSha(hovered.sha)}
          </Typography>
          <Typography component="span" variant="caption" sx={{ color: "#e6edf3", fontWeight: 600 }}>
            {hovered.msg}
          </Typography>
          <Typography variant="caption" sx={{ display: "block" }} color="text.secondary">
            {hovered.author} · {timeAgo(hovered.date)}
            {hovered.prNumber ? " · fusion sur " + branch : ""}
          </Typography>
        </Box>
      )}

      <Box sx={{ display: "flex", gap: 1, alignItems: "center", px: 1.25, py: 0.5, borderTop: "1px solid #262d38" }}>
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
          <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", background: LANE_COLORS[0], display: "inline-block" }} />
          <Typography variant="caption" color="text.secondary">main</Typography>
        </Box>
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
          <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", background: LANE_COLORS[1], display: "inline-block" }} />
          <Typography variant="caption" color="text.secondary">branche fusionnée (PR #…)</Typography>
        </Box>
      </Box>
    </Box>
  );
}
