import { useEffect, useState } from "react";
import { gh, timeAgo } from "../api/github";
import type { IssueListResponse, IssueItem } from "../api/github";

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

  if (error) return <div className="error-box">{error}</div>;
  if (!issues) return <div className="spinner-line">Chargement des issues…</div>;
  if (issues.length === 0) return <div className="empty-state">Aucune issue.</div>;

  return (
    <div className="list-box">
      {issues.map((issue: IssueItem) => (
        <div className="list-row" key={issue.id}>
          <span className={`state-badge ${issue.state === "open" ? "open" : "closed"}`}>
            {issue.state === "open" ? "☰ ouverte" : "✓ fermée"}
          </span>
          <div style={{ minWidth: 0 }}>
            <a className="title" href={issue.html_url} target="_blank" rel="noreferrer">
              {issue.title} <span className="muted">#{issue.number}</span>
            </a>
            <div className="sub">
              {issue.user?.login} · {timeAgo(issue.created_at)}
              {issue.labels?.length > 0 && (
                <span style={{ marginLeft: 8 }}>
                  {issue.labels.map((l) => (
                    <span key={l.name} className="label-tag" style={{ color: `#${l.color}` }}>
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
