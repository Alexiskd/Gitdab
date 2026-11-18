import { useEffect, useState } from "react";
import { gh, timeAgo } from "../api/github";
import type { PullListResponse, PullItem } from "../api/github";

export function PRBadge({ pr }: { pr: PullItem }) {
  const cls = pr.merged_at ? "merged" : pr.draft ? "draft" : pr.state === "open" ? "open" : "closed";
  const label = pr.merged_at ? "fusionnée" : pr.draft ? "brouillon" : pr.state === "open" ? "ouverte" : "fermée";
  return <span className={`state-badge ${cls}`}>⇄ {label}</span>;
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

  if (error) return <div className="error-box">{error}</div>;
  if (!prs) return <div className="spinner-line">Chargement des pull requests…</div>;
  if (prs.length === 0) return <div className="empty-state">Aucune pull request.</div>;

  return (
    <div className="list-box">
      {prs.map((pr) => (
        <div className="list-row" key={pr.id}>
          <PRBadge pr={pr} />
          <div style={{ minWidth: 0 }}>
            <a className="title" href={pr.html_url} target="_blank" rel="noreferrer">
              {pr.title} <span className="muted">#{pr.number}</span>
            </a>
            <div className="sub">
              {pr.user?.login} a ouvert cette PR {timeAgo(pr.created_at)} ·{" "}
              <code>{pr.head.ref}</code> → <code>{pr.base.ref}</code>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
