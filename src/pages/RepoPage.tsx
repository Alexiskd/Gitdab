import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { gh, timeAgo } from "../api/github";
import type { Repo } from "../api/github";
import CodeTab from "../components/CodeTab";
import CommitsTab from "../components/CommitsTab";
import BranchesTab from "../components/BranchesTab";
import PullsTab from "../components/PullsTab";
import IssuesTab from "../components/IssuesTab";
import NotFound from "../components/NotFound";
import ConnectionsPanel from "../components/graph/ConnectionsPanel";
import type { GraphLayout } from "../components/graph/ConnectionsPanel";

const TABS = [
  { id: "code", label: "Code" },
  { id: "commits", label: "Commits" },
  { id: "branches", label: "Branches" },
  { id: "pulls", label: "Pull requests" },
  { id: "issues", label: "Issues" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export type TreeViewMode = "3d" | "flat";

const GRAPH_LAYOUT_KEY = "gitdab_graph_layout";
const GRAPH_LAYOUTS: GraphLayout[] = ["mini_inline", "dock", "overlay", "grand"];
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

function initialGraphLayout(): GraphLayout {
  try {
    const stored = localStorage.getItem(GRAPH_LAYOUT_KEY);
    if (stored && GRAPH_LAYOUTS.includes(stored as GraphLayout)) return stored as GraphLayout;
  } catch {
    /* stockage indisponible */
  }
  return "mini_inline";
}

export default function RepoPage() {
  const { owner = "", repo = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("t") ?? "code") as TabId;
  const branch = searchParams.get("branch") ?? "";

  const [repoData, setRepoData] = useState<Repo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [graphLayout, setGraphLayout] = useState<GraphLayout>(initialGraphLayout);
  const [treeView, setTreeView] = useState<TreeViewMode>(initialTreeView);

  const changeTreeView = (v: TreeViewMode) => {
    setTreeView(v);
    try {
      localStorage.setItem(TREE_VIEW_KEY, v);
    } catch {
      /* stockage indisponible */
    }
  };

  const changeGraphLayout = (l: GraphLayout) => {
    setGraphLayout(l);
    try {
      localStorage.setItem(GRAPH_LAYOUT_KEY, l);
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
  if (!repoData) return <div className="spinner-line">Chargement du dépôt…</div>;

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
    <div className="repo-shell">
      <div className="repo-main">
      <div className="repo-crumbs" style={{ marginBottom: 8, fontSize: 18 }}>
        <Link to={`/${owner}`}>{owner}</Link>
        <span className="muted">/</span>
        <Link to={`/${owner}/${repo}`}>{repo}</Link>
        {repoData.fork && <span className="branch-default">fork</span>}
        <a href={repoData.html_url} target="_blank" rel="noreferrer" style={{ fontSize: 13, marginLeft: 12 }}>
          voir sur GitHub ↗
        </a>
      </div>

      <div className="repo-stats" style={{ display: "flex", gap: 18, color: "var(--text-dim)", marginBottom: 16, fontSize: 13, flexWrap: "wrap" }}>
        <span>★ {repoData.stargazers_count.toLocaleString("fr-FR")}</span>
        <span>forks · {repoData.forks_count.toLocaleString("fr-FR")}</span>
        <span>issues ouvertes · {repoData.open_issues_count.toLocaleString("fr-FR")}</span>
        {repoData.language && (
          <span>
            <span className="lang-dot" style={{ background: "var(--accent)" }} />
            {repoData.language}
          </span>
        )}
        <span>mise à jour {timeAgo(repoData.updated_at)}</span>
      </div>

      <nav className="tab-bar">
        {TABS.map((t) => (
          <a
            key={t.id}
            className={tab === t.id ? "active" : ""}
            style={{ cursor: "pointer" }}
            onClick={() => update("t", t.id === "code" ? undefined : t.id)}
          >
            {t.label}
          </a>
        ))}
      </nav>

      {tab === "code" && (
        <>
          <div className="tree-mode-row">
            <div className="tree-mode-toggle" role="group" aria-label="Mode d'affichage de l'arborescence">
              <button
                className={treeView === "flat" ? "active" : ""}
                onClick={() => changeTreeView("flat")}
              >
                2D plat
              </button>
              <button
                className={treeView === "3d" ? "active" : ""}
                onClick={() => changeTreeView("3d")}
              >
                3D
              </button>
            </div>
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
          <p className="muted" style={{ marginTop: 0 }}>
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

      <div className={graphLayout === "dock" ? "graph-side" : `graph-slot graph-slot-${graphLayout}`}>
        <ConnectionsPanel
          owner={owner}
          repo={repo}
          branch={branch}
          defaultBranch={repoData.default_branch}
          layout={graphLayout}
          onLayoutChange={changeGraphLayout}
        />
      </div>
    </div>
  );
}
