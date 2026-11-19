import { useEffect, useState } from "react";
import { gh, timeAgo } from "../api/github";
import type { IssueListResponse, IssueItem } from "../api/github";
import { BaguetteClosedIcon, BaguetteOpenedIcon } from "../theme";

export default function IssuesTab({ owner, repo }: { owner: string; repo: string }) {
  const [issues, setIssues] = useState<IssueListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gh<IssueListResponse>(`/repos/${owner}/${repo}/issues?state=all&per_page=50`)
      .then((data) => !cancelled && setIssues(data.filter((i) => !i.pull_request)))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => { cancelled = true; };
  }, [owner, repo]);

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!issues) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement des issues…</div>;
  if (issues.length === 0) return <div className="text-center text-muted py-12">Aucune issue.</div>;

  return (
    <div className="rounded-lg border border-line overflow-hidden bg-canvas">
      {issues.map((issue: IssueItem) => (
        <div className="flex gap-3.5 px-4 py-3 border-b border-hairline last:border-b-0 items-start bg-canvas" key={issue.id}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0 ${
              issue.state === "open" ? "bg-open text-white" : "bg-danger text-white"
            }`}
          >
            {issue.state === "open" ? (
                    <BaguetteOpenedIcon fontSize="small" sx={{ fontSize: 18, verticalAlign: "middle", mr: 0.5 }} />
                  ) : (
                    <BaguetteClosedIcon fontSize="small" sx={{ fontSize: 18, verticalAlign: "middle", mr: 0.5 }} />
                  )}
            {issue.state === "open" ? "ouverte" : "fermée"}
          </span>
          <div className="min-w-0">
            <a className="font-semibold text-fg no-underline hover:underline" href={issue.html_url} target="_blank" rel="noreferrer">
              {issue.title} <span className="text-muted font-normal">#{issue.number}</span>
            </a>
            <div className="text-muted text-xs mt-0.5">
              {issue.user?.login} · {timeAgo(issue.created_at)}
              {issue.labels?.length > 0 && (
                <span style={{ marginLeft: 8 }}>
                  {issue.labels.map((l) => (
                    <span key={l.name} className="inline-block rounded-full px-2 py-px text-[11px] font-semibold border border-line mr-1" style={{ color: `#${l.color}` }}>
                      {l.name}
                    </span>
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
