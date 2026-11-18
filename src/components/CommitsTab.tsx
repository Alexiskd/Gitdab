import { useEffect, useState } from "react";
import { gh } from "../api/github";
import type { CommitItem, CommitListResponse } from "../api/github";

export default function CommitsTab({ owner, repo, branch }: { owner: string; repo: string; branch: string }) {
  const [commits, setCommits] = useState<CommitItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCommits(null);
    gh<CommitListResponse>(`/repos/${owner}/${repo}/commits?per_page=50${branch ? `&sha=${branch}` : ""}`)
      .then((data) => !cancelled && setCommits(data))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => { cancelled = true; };
  }, [owner, repo, branch]);

  if (error) return <div className="error-box">{error}</div>;
  if (!commits) return <div className="spinner-line">Chargement de l'historique…</div>;
  if (commits.length === 0) return <div className="empty-state">Aucun commit — dépôt vide ou branche inconnue.</div>;

  return (
    <div className="list-box">
      {commits.map((c) => {
        const message = c.commit.message.split("\n")[0];
        return (
          <div className="list-row" key={c.sha}>
            {c.author?.avatar_url && <img className="avatar" src={c.author.avatar_url} alt="" />}
            <div style={{ minWidth: 0 }}>
              <div className="title">{message}</div>
              <div className="sub">
                {c.author?.login ?? c.commit.author?.name ?? "inconnu"} · commité{" "}
                {new Date(c.commit.author?.date ?? "").toLocaleString("fr-FR")}
              </div>
            </div>
            <a className="sha-chip" href={c.html_url} target="_blank" rel="noreferrer">
              {c.sha.slice(0, 7)}
            </a>
          </div>
        );
      })}
    </div>
  );
}
