import { useEffect, useState } from "react";
import { api, candidatures } from "./api.js";
import LoginPage from "./components/LoginPage.jsx";
import OffresPage from "./components/OffresPage.jsx";
import CandidaturesPage from "./components/CandidaturesPage.jsx";
import MachinePage from "./components/MachinePage.jsx";

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = chargement
  const [invite, setInvite] = useState(() => sessionStorage.getItem("invite") === "1");
  const [tab, setTab] = useState("offres");
  const [mesCandidatures, setMesCandidatures] = useState(candidatures.list);
  const authError = new URLSearchParams(location.search).get("auth_error");

  useEffect(() => {
    api.me().then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="center muted">Chargement…</div>;

  if (!user && !invite) {
    return (
      <LoginPage
        error={authError}
        onGuest={() => {
          sessionStorage.setItem("invite", "1");
          setInvite(true);
        }}
      />
    );
  }

  const logout = async () => {
    await api.logout();
    sessionStorage.removeItem("invite");
    setUser(null);
    setInvite(false);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Gitdab <span>Offres</span></div>
        <nav>
          <button className={tab === "offres" ? "tab active" : "tab"} onClick={() => setTab("offres")}>
            Offres
          </button>
          <button
            className={tab === "candidatures" ? "tab active" : "tab"}
            onClick={() => setTab("candidatures")}
          >
            Mes candidatures ({mesCandidatures.length})
          </button>
          <button className={tab === "machine" ? "tab active" : "tab"} onClick={() => setTab("machine")}>
            Machine
          </button>
        </nav>
        <div className="user">
          {user ? `${user.prenom} ${user.nom}`.trim() || user.email : "Invité"}
          <button className="link" onClick={logout}>
            {user ? "Déconnexion" : "Se connecter"}
          </button>
        </div>
      </header>

      {tab === "machine" ? (
        <MachinePage />
      ) : tab === "offres" ? (
        <OffresPage
          applied={new Set(mesCandidatures.map((c) => c.id))}
          onApply={(offre) => setMesCandidatures(candidatures.add(offre))}
        />
      ) : (
        <CandidaturesPage
          list={mesCandidatures}
          onRemove={(id) => setMesCandidatures(candidatures.remove(id))}
        />
      )}
    </div>
  );
}
