const ERRORS = {
  config: "Connexion France Travail pas encore configurée (FT_CLIENT_ID / FT_CLIENT_SECRET manquants sur le serveur).",
  state: "La connexion a expiré, réessaie.",
  access_denied: "Connexion annulée.",
  france_travail: "France Travail n'a pas validé la connexion (accès France Travail Connect requis).",
};

export default function LoginPage({ error, onGuest }) {
  return (
    <div className="login">
      <div className="login-card">
        <h1>Gitdab <span>Offres</span></h1>
        <p className="muted">Toutes les offres France Travail, et le suivi de tes candidatures.</p>

        {error && <div className="alert">{ERRORS[error] || `Erreur de connexion : ${error}`}</div>}

        <a className="btn btn-ft" href="/api/auth/login">
          Se connecter avec France Travail
        </a>
        <button className="btn btn-ghost" onClick={onGuest}>
          Continuer sans compte
        </button>

        <p className="small muted">
          La connexion utilise ton identifiant France Travail. Ton mot de passe n'est jamais vu par
          l'application.
        </p>
      </div>
    </div>
  );
}
