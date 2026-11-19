import { useEffect, useState } from "react";
import { gh, timeAgo } from "../api/github";
import type { PullListResponse, PullItem } from "../api/github";
import { BaguetteMergeIcon } from "../theme";

export function PRBadge({ pr }: { pr: PullItem }) {
  const cls = pr.merged_at
    ? "bg-merge text-white"
    : pr.draft
      ? "bg-line text-muted border border-line"
      : pr.state === "open"
        ? "bg-open text-white"
        : "bg-danger text-white";
  const label = pr.merged_at ? "fusionnée" : pr.draft ? "brouillon" : pr.state === "open" ? "ouverte" : "fermée";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0 ${cls}`}>
      <BaguetteMergeIcon fontSize="small" sx={{ fontSize: 18, verticalAlign: "middle" }} />
      {label}
    </span>
  );
}

export default function PullsTab({ owner, repo }: { owner: string; repo: string }) {
  const [prs, setPrs] = useState<PullListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gh<PullListResponse>(`/repos/${owner}/${repo}/pulls?state=all&per_page=50`)
      .then((data) => !cancelled && setPrs(data))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => { cancelled = true; };
  }, [owner, repo]);

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!prs) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement des pull requests…</div>;
  if (prs.length === 0) return <div className="text-center text-muted py-12">Aucune pull request.</div>;

  return (
    <div className="rounded-lg border border-line overflow-hidden bg-canvas">
      {prs.map((pr) => (
        <div className="flex gap-3.5 px-4 py-3 border-b border-hairline last:border-b-0 items-start bg-canvas" key={pr.id}>
          <PRBadge pr={pr} />
          <div className="min-w-0">
            <a className="font-semibold text-fg no-underline hover:underline" href={pr.html_url} target="_blank" rel="noreferrer">
              {pr.title} <span className="text-muted font-normal">#{pr.number}</span>
            </a>
            <div className="text-muted text-xs mt-0.5">
              {pr.user?.login} a ouvert cette PR {timeAgo(pr.created_at)} ·{" "}
              <code className="font-mono text-[11px]">{pr.head.ref}</code> → <code className="font-mono text-[11px]">{pr.base.ref}</code>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
