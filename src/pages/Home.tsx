import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { gh, timeAgo } from "../api/github";
import type { Repo } from "../api/github";

const FEATURES = [
  { emoji: "🗂", title: "Code d'un dépôt", text: "Arborescence, fichiers et README navigables, commes sur GitHub." },
  { emoji: "📜", title: "Historique", text: "Commits, branches : parcourez l'historique d'un projet en un clic." },
  { emoji: "⇄", title: "Pull requests & Issues", text: "Discussions, statuts et labels ouverts directement ici." },
  { emoji: "🧊", title: "Graphe 3D", text: "Visualisez branches, commits et PRs en 3D — le graphe git comme vous ne l'avez jamais vu." },
];

export default function Home() {
  const { owner } = useParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(owner ?? "");
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ login: string; avatar_url: string; type: string; bio: string | null } | null>(null);

  useEffect(() => {
    if (!owner) {
      setRepos(null);
      setProfile(null);
      setError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await gh<Repo[]>(`/users/${owner}/repos?per_page=100&sort=updated`);
        const user = await gh<{ login: string; avatar_url: string; type: string; bio: string | null }>(`/users/${owner}`);
        if (cancelled) return;
        setProfile(user);
        setRepos(list);
        setQ(owner);
      } catch {
        if (!cancelled) setError(`Impossible de lister les dépôts de « ${owner} » (utilisateur inconnu ou limite d'API atteinte).`);
      }
    })();
    return () => { cancelled = true; };
  }, [owner, navigate]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = q.trim();
    if (value) navigate(`/${value}`);
  }

  if (!owner) {
    return (
      <>
        <section className="hero">
          <h1>
            Git<span>dab</span>
          </h1>
          <p>Le client GitHub que vous pilotez dans une conversation.</p>
          <form onSubmit={submit}>
            <input
              autoFocus
              placeholder="utilisateur, organisation ou propriétaire/repo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button type="submit">Explorer</button>
          </form>
        </section>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <div className="feature" key={f.title}>
              <h3>
                {f.emoji} {f.title}
              </h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="profile-header">
        {profile?.avatar_url && <img src={profile.avatar_url} alt={profile.login} />}
        <div>
          <h2>{owner}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {profile?.type === "Organization" ? "Organisation" : "Utilisateur"} · {repos?.length ?? "…"} dépôts publics
            {profile?.bio ? ` · ${profile.bio}` : ""}
          </p>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {!repos && !error && <div className="spinner-line">Chargement des dépôts…</div>}

      {repos && (
        <div className="repo-grid">
          {repos.map((r) => (
            <Link to={`/${owner}/${r.name}`} className="repo-card" key={r.id}>
              <h3>{r.name}</h3>
              <p className="muted" style={{ margin: 0, minHeight: 20, fontSize: 13 }}>
                {r.description ?? "Pas de description."}
              </p>
              <div className="meta">
                {r.language && (
                  <span>
                    <span className="lang-dot" style={{ background: "var(--accent)" }} />
                    {r.language}
                  </span>
                )}
                <span>★ {r.stargazers_count}</span>
                <span>issues {r.open_issues_count}</span>
                <span style={{ marginLeft: "auto" }}>{timeAgo(r.updated_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
