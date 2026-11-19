import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Fab from "@mui/material/Fab";
import Tooltip from "@mui/material/Tooltip";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import { gh, timeAgo } from "../api/github";
import type { Repo } from "../api/github";
import CodeTab from "../components/CodeTab";
import CommitsTab from "../components/CommitsTab";
import BranchesTab from "../components/BranchesTab";
import PullsTab from "../components/PullsTab";
import IssuesTab from "../components/IssuesTab";
import NotFound from "../components/NotFound";
import GitGraph2D from "../components/graph/GitGraph2D";
import GitGraphPanel from "../components/graph/GitGraphPanel";

const TABS = [
  { id: "code", label: "Code" },
  { id: "commits", label: "Commits" },
  { id: "branches", label: "Branches" },
  { id: "pulls", label: "Pull requests" },
  { id: "issues", label: "Issues" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export type TreeViewMode = "3d" | "flat";

const TREE_VIEW_KEY = "gitdab_tree_view";
const TREE_VIEWS: TreeViewMode[] = ["3d", "flat"];

function initialTreeView(): TreeViewMode {
  try {
    const stored = localStorage.getItem(TREE_VIEW_KEY);
    if (stored && TREE_VIEWS.includes(stored as TreeViewMode)) return stored as TreeViewMode;
  } catch {
    /* stockage indisponible */
  }
  return "3d";
}


export default function RepoPage() {
  const { owner = "", repo = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("t") ?? "code") as TabId;
  const branch = searchParams.get("branch") ?? "";

  const [repoData, setRepoData] = useState<Repo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [treeView, setTreeView] = useState<TreeViewMode>(initialTreeView);
  const [graph3dOpen, setGraph3dOpen] = useState(false);

  const changeTreeView = (v: TreeViewMode) => {
    setTreeView(v);
    try {
      localStorage.setItem(TREE_VIEW_KEY, v);
    } catch {
      /* stockage indisponible */
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await gh<Repo>(`/repos/${owner}/${repo}`);
        if (!cancelled) setRepoData(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Erreur inconnue");
      }
    })();
    return () => { cancelled = true; };
  }, [owner, repo]);

  if (error) return <NotFound message={error} />;
  if (!repoData) return <div className="py-8 text-center text-muted tracking-[2px]">Chargement du dépôt…</div>;

  const update = (key: string, value?: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === undefined) next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
  };

  const setBranchAndTab = (b: string, t?: string) => {
    const next = new URLSearchParams(searchParams);
    if (b && b !== repoData.default_branch) next.set("branch", b);
    else next.delete("branch");
    next.delete("p");
    if (t) next.set("t", t.toLowerCase());
    setSearchParams(next);
  };

  return (
    <div className="flex gap-[18px] items-start relative max-lg:flex-col-reverse">
      <div className="flex-1 min-w-0">
      <div className="text-base flex gap-1.5 items-center" style={{ marginBottom: 8 }}>
        <Link to={`/${owner}`} className="font-semibold">{owner}</Link>
        <span className="text-muted">/</span>
        <Link to={`/${owner}/${repo}`} className="font-semibold">{repo}</Link>
        {repoData.fork && <span className="text-muted text-xs border border-line rounded-full px-2 py-0">fork</span>}
        <a href={repoData.html_url} target="_blank" rel="noreferrer" style={{ fontSize: 13, marginLeft: 12 }}>
          voir sur GitHub ↗
        </a>
      </div>

      <div className="flex gap-[18px] text-muted mb-4 text-[13px] flex-wrap">
        <span>★ {repoData.stargazers_count.toLocaleString("fr-FR")}</span>
        <span>forks · {repoData.forks_count.toLocaleString("fr-FR")}</span>
        <span>issues ouvertes · {repoData.open_issues_count.toLocaleString("fr-FR")}</span>
        {repoData.language && (
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-full mr-1 align-middle" style={{ background: "var(--accent)" }} />
            {repoData.language}
          </span>
        )}
        <span>mise à jour {timeAgo(repoData.updated_at)}</span>
      </div>

      <nav className="flex gap-1 border-b border-line mb-5 flex-wrap">
        {TABS.map((t) => (
          <a
            key={t.id}
            className={`px-4 py-2 text-fg border-b-2 border-transparent flex items-center gap-2 cursor-pointer hover:no-underline ${
              tab === t.id ? "border-b-[#f78166] font-semibold" : "hover:border-b-line"
            }`}
            onClick={() => update("t", t.id === "code" ? undefined : t.id)}
          >
            {t.label}
          </a>
        ))}
      </nav>

      {tab === "code" && (
        <>
          <div className="flex justify-end mb-2.5">
            <ToggleButtonGroup
              size="small"
              exclusive
              value={treeView}
              onChange={(_, v) => v && changeTreeView(v)}
              aria-label="Mode d'affichage de l'arborescence"
            >
              <ToggleButton value="flat">2D plat</ToggleButton>
              <ToggleButton value="3d">3D</ToggleButton>
            </ToggleButtonGroup>
          </div>
          <CodeTab
            owner={owner}
            repo={repo}
            branch={branch}
            onBranchChange={(b) => setBranchAndTab(b)}
            treeView={treeView}
          />
        </>
      )}
      {tab === "commits" && (
        <>
          <p className="text-muted" style={{ marginTop: 0 }}>
            branche : <strong>{branch || repoData.default_branch}</strong>
          </p>
          <CommitsTab owner={owner} repo={repo} branch={branch || repoData.default_branch} />
        </>
      )}
      {tab === "branches" && (
        <BranchesTab
          owner={owner}
          repo={repo}
          defaultBranch={repoData.default_branch}
          currentBranch={branch}
          onBranchChange={setBranchAndTab}
        />
      )}
      {tab === "pulls" && <PullsTab owner={owner} repo={repo} />}
      {tab === "issues" && <IssuesTab owner={owner} repo={repo} />}

      </div>

      <div className="w-[340px] shrink-0 sticky top-[88px] flex flex-col gap-3 max-h-[calc(100vh-100px)] overflow-y-auto max-lg:w-full max-lg:static">
        <GitGraph2D owner={owner} repo={repo} branch={branch || repoData.default_branch} />
      </div>

      {!graph3dOpen && (
        <Tooltip title="Ouvrir le graphe Git 3D" placement="right">
          <Fab
            size="small"
            color="success"
            aria-label="Ouvrir le graphe Git 3D"
            onClick={() => setGraph3dOpen(true)}
            sx={{ position: "fixed", top: 68, right: 16, zIndex: 1150 }}
          >
            <AccountTreeIcon fontSize="small" />
          </Fab>
        </Tooltip>
      )}

      {graph3dOpen && (
        <GitGraphPanel
          owner={owner}
          repo={repo}
          defaultBranch={repoData.default_branch}
          onClose={() => setGraph3dOpen(false)}
        />
      )}
    </div>
  );
}
