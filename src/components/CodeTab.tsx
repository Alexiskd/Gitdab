import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { gh, decodeBase64, BINARY_EXT } from "../api/github";
import type { ContentEntry, Branch } from "../api/github";
import StepViewer from "./step/StepViewer";
import FileTree3D from "./tree/FileTree3D";
import FileTreeFlat from "./tree/FileTreeFlat";
import type { TreeViewMode } from "../pages/RepoPage";

const STEP_EXT = /\.(step|stp)$/i;

export default function CodeTab({ owner, repo, branch, onBranchChange, treeView }: {
  owner: string;
  repo: string;
  branch: string;
  onBranchChange: (b: string) => void;
  treeView: TreeViewMode;
}) {
  const [params] = useSearchParams();
  const path = params.get("p") ?? "";
  const [payload, setPayload] = useState<{ entries?: ContentEntry[]; file?: { name: string; content: string } } | null>(null);
  const [readmeContent, setReadmeContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    gh<Branch[]>(`/repos/${owner}/${repo}/branches?per_page=30`).then(setBranches).catch(() => {});
  }, [owner, repo]);

  useEffect(() => {
    let cancelled = false;
    setPayload(null);
    setError(null);
    gh<ContentEntry[] | ContentEntry>(`/repos/${owner}/${repo}/contents/${path}${branch ? `?ref=${branch}` : ""}`)
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data)) setPayload({ entries: data });
        else {
          const binary = BINARY_EXT.test(data.name);
          setPayload({
            file: {
              name: data.name,
              content: binary ? "(fichier binaire — utilisez le lien de téléchargement)" : decodeBase64(data.content ?? ""),
            },
          });
        }
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Erreur"));
    return () => { cancelled = true; };
  }, [owner, repo, path, branch]);

  useEffect(() => {
    let cancelled = false;
    if (payload?.file) return;
    gh<{ content: string }>(`/repos/${owner}/${repo}/readme${branch ? `?ref=${branch}` : ""}`)
      .then((r) => !cancelled && setReadmeContent(decodeBase64(r.content)))
      .catch(() => !cancelled && setReadmeContent(null));
    return () => { cancelled = true; };
  }, [owner, repo, branch, payload]);

  if (error) return <div className="error-box">{error}</div>;
  if (!payload) return <div className="spinner-line">Chargement du code…</div>;

  const nav = (p: string) => `/${owner}/${repo}?${branch ? `branch=${branch}&` : ""}${p ? `p=${p}` : ""}`;

  return (
    <div>
      <div className="branch-select">
        <select value={branch} onChange={(e) => onBranchChange(e.target.value)}>
          {branches.length === 0 && <option value="">Branche par défaut</option>}
          {branches.map((b) => (
            <option key={b.name} value={b.name}>{b.name}</option>
          ))}
        </select>
        <span className="muted">
          <Link to={nav("")}>{repo}</Link>
          {path &&
            path.split("/").map((part, i, arr) => {
              const sub = arr.slice(0, i + 1).join("/");
              const last = i === arr.length - 1;
              return (
                <span key={sub}>
                  {" / "}
                  {last ? <strong>{part}</strong> : <Link to={nav(sub)}>{part}</Link>}
                </span>
              );
            })}
        </span>
      </div>

      {!payload.file && treeView === "3d" && (
        <FileTree3D owner={owner} repo={repo} branch={branch} navPath={nav} />
      )}

      {!payload.file && treeView === "flat" && payload.entries && (
        <FileTreeFlat entries={payload.entries} path={path} navPath={nav} />
      )}

      {payload.file && STEP_EXT.test(payload.file.name) && (
        <div className="step-split">
          <div className="step-panel">
            <div className="readme-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="file-icon file" style={{ color: "#6ea8ff" }}>◆</span>
              Prévisualisation 3D · {payload.file.name}
            </div>
            <div className="step-viewer-wrap">
              <StepViewer owner={owner} repo={repo} path={path} branch={branch} fileName={payload.file.name} />
            </div>
          </div>
          <div className="readme-box step-code">
            <div className="readme-title">{payload.file.name}</div>
            <pre className="markdown-body">
              <code>{payload.file.content || "(aperçu du texte indisponible — fichier trop volumineux pour un affichage texte)"}</code>
            </pre>
          </div>
        </div>
      )}

      {payload.file && !STEP_EXT.test(payload.file.name) && (
        <div className="readme-box">
          <div className="readme-title">{payload.file.name}</div>
          <pre className="markdown-body">
            <code>{payload.file.content}</code>
          </pre>
        </div>
      )}

      {!payload.file && readmeContent !== null && (
        <div className="readme-box">
          <div className="readme-title">README</div>
          <pre className="markdown-body">
            <code>{readmeContent}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
