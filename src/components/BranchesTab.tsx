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

  if (error) return <div className="error-box">{error}</div>;
  if (!branches) return <div className="spinner-line">Chargement des branches…</div>;

  return (
    <div className="list-box">
      {branches.map((b) => (
        <div className="list-row" key={b.name}>
          <div>
            <a
              className="title"
              onClick={() => onBranchChange(b.name, "Commits")}
              style={{ cursor: "pointer" }}
            >
              {b.name}
            </a>{" "}
            {b.name === defaultBranch && <span className="branch-default">défaut</span>}
            {b.name === (currentBranch || defaultBranch) && <span className="branch-default">consultée</span>}
            <div className="sub">tip {b.commit.sha.slice(0, 7)}{b.protected ? " · protégée" : ""}</div>
          </div>
          <a className="sha-chip" href={`https://github.com/${owner}/${repo}/tree/${b.name}`} target="_blank" rel="noreferrer">
            voir sur GitHub ↗
          </a>
        </div>
      ))}
    </div>
  );
}
