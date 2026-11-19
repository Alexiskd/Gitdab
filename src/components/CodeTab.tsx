import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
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

  if (error) return <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>;
  if (!payload) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement du code…</div>;

  const nav = (p: string) => `/${owner}/${repo}?${branch ? `branch=${branch}&` : ""}${p ? `p=${p}` : ""}`;

  return (
    <div>
      <div className="mb-3.5 flex gap-2.5 items-center flex-wrap">
        <TextField
          select
          size="small"
          value={branch}
          onChange={(e) => onBranchChange(e.target.value)}
          sx={{ minWidth: 200, "& .MuiOutlinedInput-root": { background: "var(--bg-raise)", borderRadius: 2 } }}
        >
          {branches.length === 0 && <MenuItem value="">Branche par défaut</MenuItem>}
          {branches.map((b) => (
            <MenuItem key={b.name} value={b.name}>{b.name}</MenuItem>
          ))}
        </TextField>
        <span className="text-muted">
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
        <div className="flex gap-3.5 items-stretch mt-1 max-[980px]:flex-col">
          <div className="flex-[2.3] min-w-0 rounded-lg border border-line overflow-hidden bg-sunken">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line font-semibold text-[13px]">
              <span className="text-muted" style={{ color: "#6ea8ff" }}>◆</span>
              Prévisualisation 3D · {payload.file.name}
            </div>
            <div className="h-[max(62vh,480px)]">
              <StepViewer owner={owner} repo={repo} path={path} branch={branch} fileName={payload.file.name} />
            </div>
          </div>
          <div className="flex-1 min-w-0 mt-0 self-stretch border border-line rounded-lg overflow-hidden bg-surface">
            <div className="px-4 py-2.5 border-b border-line font-semibold text-[13px]">{payload.file.name}</div>
            <pre className="markdown-body" style={{ maxHeight: "62vh" }}>
              <code>{payload.file.content || "(aperçu du texte indisponible — fichier trop volumineux pour un affichage texte)"}</code>
            </pre>
          </div>
        </div>
      )}

      {payload.file && !STEP_EXT.test(payload.file.name) && (
        <div className="border border-line rounded-lg overflow-hidden bg-surface">
          <div className="px-4 py-2.5 border-b border-line font-semibold text-[13px]">{payload.file.name}</div>
          <pre className="markdown-body">
            <code>{payload.file.content}</code>
          </pre>
        </div>
      )}

      {!payload.file && readmeContent !== null && (
        <div className="border border-line rounded-lg mt-5 overflow-hidden bg-surface">
          <div className="px-4 py-2.5 border-b border-line font-semibold text-[13px]">README</div>
          <pre className="markdown-body">
            <code>{readmeContent}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
