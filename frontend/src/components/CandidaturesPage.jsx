export default function CandidaturesPage({ list, onRemove }) {
  if (!list.length) {
    return (
      <main className="page">
        <p className="muted center">Aucune candidature pour l'instant. Clique sur « Postuler » dans les offres.</p>
      </main>
    );
  }
  return (
    <main className="page">
      <ul className="offres">
        {list.map((c) => (
          <li key={c.id} className="offre">
            <div className="offre-head">
              <div>
                <h3>{c.intitule}</h3>
                <p className="muted">
                  {c.entreprise} · {c.lieu}
                </p>
                <span className="tag">Postulé le {new Date(c.date).toLocaleDateString("fr-FR")}</span>
              </div>
              <div className="actions">
                <a className="btn btn-ghost" href={c.url} target="_blank" rel="noopener">
                  Ouvrir
                </a>
                <button className="btn btn-ghost" onClick={() => onRemove(c.id)}>
                  Retirer
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
