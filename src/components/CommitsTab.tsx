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

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!commits) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement de l'historique…</div>;
  if (commits.length === 0) return <div className="text-center text-muted py-12">Aucun commit — dépôt vide ou branche inconnue.</div>;

  return (
    <div className="rounded-lg border border-line overflow-hidden bg-canvas">
      {commits.map((c) => {
        const message = c.commit.message.split("\n")[0];
        return (
          <div className="flex gap-3.5 px-4 py-3 border-b border-hairline last:border-b-0 items-start bg-canvas" key={c.sha}>
            {c.author?.avatar_url && <img className="h-[26px] w-[26px] rounded-full" src={c.author.avatar_url} alt="" />}
            <div className="min-w-0">
              <div className="font-semibold text-fg">{message}</div>
              <div className="text-muted text-xs mt-0.5">
                {c.author?.login ?? c.commit.author?.name ?? "inconnu"} · commité{" "}
                {new Date(c.commit.author?.date ?? "").toLocaleString("fr-FR")}
              </div>
            </div>
            <a className="ml-auto font-mono text-xs bg-surface border border-line rounded-md px-2 py-0.5 text-muted whitespace-nowrap no-underline" href={c.html_url} target="_blank" rel="noreferrer">
              {c.sha.slice(0, 7)}
            </a>
          </div>
        );
      })}
    </div>
  );
}
