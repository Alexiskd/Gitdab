import { useEffect, useState } from "react";
import { gh } from "../api/github";
import type { Branch, BranchListResponse } from "../api/github";

export default function BranchesTab({ owner, repo, defaultBranch, onBranchChange, currentBranch }: {
  owner: string;
  repo: string;
  defaultBranch: string;
  onBranchChange: (b: string, tab?: string) => void;
  currentBranch: string;
}) {
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gh<BranchListResponse>(`/repos/${owner}/${repo}/branches?per_page=100`)
      .then((data) => !cancelled && setBranches(data))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => { cancelled = true; };
  }, [owner, repo]);

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!branches) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement des branches…</div>;

  return (
    <div className="rounded-lg border border-line overflow-hidden bg-canvas">
      {branches.map((b) => (
        <div className="flex gap-3.5 px-4 py-3 border-b border-hairline last:border-b-0 items-start bg-canvas" key={b.name}>
          <div>
            <a className="font-semibold cursor-pointer" onClick={() => onBranchChange(b.name, "Commits")}>
              {b.name}
            </a>{" "}
            {b.name === defaultBranch && <span className="text-muted text-xs border border-line rounded-full px-2 py-0">défaut</span>}
            {b.name === (currentBranch || defaultBranch) && <span className="text-muted text-xs border border-line rounded-full px-2 py-0">consultée</span>}
            <div className="text-muted text-xs mt-0.5">tip {b.commit.sha.slice(0, 7)}{b.protected ? " · protégée" : ""}</div>
          </div>
          <a className="ml-auto font-mono text-xs bg-surface border border-line rounded-md px-2 py-0.5 text-muted whitespace-nowrap no-underline" href={`https://github.com/${owner}/${repo}/tree/${b.name}`} target="_blank" rel="noreferrer">
            voir sur GitHub ↗
          </a>
        </div>
      ))}
    </div>
  );
}
