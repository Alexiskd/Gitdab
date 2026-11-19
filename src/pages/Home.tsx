import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import { gh, timeAgo } from "../api/github";
import { BaguetteCodeIcon, BaguetteCubeIcon, BaguetteHistoryIcon, BaguetteMergeIcon } from "../theme";
import type { Repo } from "../api/github";

const FEATURES = [
  { Icon: BaguetteCodeIcon, title: "Code d'un dépôt", text: "Arborescence, fichiers et README navigables, commes sur GitHub." },
  { Icon: BaguetteHistoryIcon, title: "Historique", text: "Commits, branches : parcourez l'historique d'un projet en un clic." },
  { Icon: BaguetteMergeIcon, title: "Pull requests & Issues", text: "Discussions, statuts et labels ouverts directement ici." },
  { Icon: BaguetteCubeIcon, title: "Graphe 3D", text: "Visualisez branches, commits et PRs en 3D — le graphe git comme vous ne l'avez jamais vu." },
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
        <section className="text-center pt-16 pb-10">
          <h1 className="text-[44px] mb-2 mt-0">
            Git<span className="text-good">dab</span>
          </h1>
          <p className="text-muted mb-8">Le client GitHub que vous pilotez dans une conversation.</p>
          <form onSubmit={submit} className="flex gap-2 justify-center">
            <TextField
              autoFocus
              placeholder="utilisateur, organisation ou propriétaire/repo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Recherche"
              variant="outlined"
              sx={{ width: 320, "& .MuiOutlinedInput-root": { borderRadius: 3 }, "& input": { padding: "10px 16px", fontSize: 16 } }}
            />
            <Button
              type="submit"
              variant="contained"
              disableElevation
              sx={{ px: 3, fontSize: 15, background: "var(--green)", "&:hover": { background: "var(--green-text)" } }}
            >
              Explorer
            </Button>
          </form>
        </section>
        <div className="grid grid-cols-2 gap-4 mt-14 max-lg:grid-cols-1">
          {FEATURES.map((f, i) => (
            <div
              className={`border border-line rounded-2xl p-[22px] text-left bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-accent${
                i === 0 || i === FEATURES.length - 1 ? " col-span-2 max-lg:col-span-1" : ""
              }`}
              key={f.title}
            >
              <h3 className="m-0 mb-1.5 text-[15px] flex items-center gap-1.5">
                <f.Icon sx={{ fontSize: 20, color: "text.secondary" }} />
                {f.title}
              </h3>
              <p className="m-0 text-muted text-[13px]">{f.text}</p>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="flex gap-5 items-center mb-6">
        {profile?.avatar_url && <img src={profile.avatar_url} alt={profile.login} className="w-[84px] h-[84px] rounded-full border border-line" />}
        <div>
          <h2 className="m-0">{owner}</h2>
          <p className="text-muted" style={{ margin: "4px 0 0" }}>
            {profile?.type === "Organization" ? "Organisation" : "Utilisateur"} · {repos?.length ?? "…"} dépôts publics
            {profile?.bio ? ` · ${profile.bio}` : ""}
          </p>
        </div>
      </div>

      {error && <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 my-4 text-danger">{error}</div>}
      {!repos && !error && <div className="py-8 text-center text-muted tracking-[2px]">Chargement des dépôts…</div>}

      {repos && (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(340px,1fr))] max-lg:grid-cols-1">
          {repos.map((r) => (
            <Link to={`/${owner}/${r.name}`} className="border border-line rounded-2xl p-4 bg-surface flex flex-col gap-2 no-underline text-fg shadow-sm transition hover:-translate-y-0.5 hover:border-accent" key={r.id}>
              <h3 className="m-0 text-base">{r.name}</h3>
              <p className="text-muted" style={{ margin: 0, minHeight: 20, fontSize: 13 }}>
                {r.description ?? "Pas de description."}
              </p>
              <div className="flex gap-4 text-muted text-xs items-center">
                {r.language && (
                  <span>
                    <span className="inline-block w-2.5 h-2.5 rounded-full mr-1 align-middle" style={{ background: "var(--accent)" }} />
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
