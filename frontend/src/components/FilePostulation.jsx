import { useEffect, useState } from "react";
import { api } from "../api.js";

/**
 * Mode « Postuler à toutes » : récupère les offres éligibles (sans formation, salaire >= SMIC),
 * retire celles déjà postulées, puis les enchaîne une par une.
 */
export default function FilePostulation({ filtres, applied, onApply, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    api
      .eligibles(filtres)
      .then((d) => setData({ ...d, file: d.resultats.filter((o) => !applied.has(o.id)) }))
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="file">
        <div className="alert">{error}</div>
        <button className="btn btn-ghost" onClick={onClose}>Fermer</button>
      </div>
    );
  }
  if (!data) return <div className="file center muted">Analyse des offres…</div>;

  const o = data.file[index];
  const fini = !o;

  const postuler = () => {
    window.open(o.url_postuler || (o.courriel ? `mailto:${o.courriel}` : o.url_ft), "_blank", "noopener");
    onApply(o);
    setIndex(index + 1);
  };

  return (
    <div className="file">
      <div className="file-head">
        <strong>Postuler à toutes</strong>
        <button className="link" onClick={onClose}>Fermer ✕</button>
      </div>

      <p className="small muted">
        {data.analysees} offres analysées · {data.exclues_formation} exclues (formation / alternance) ·{" "}
        {data.exclues_smic} exclues (sous le SMIC, {data.smic_horaire.toFixed(2)} €/h brut) ·{" "}
        {data.resultats.length - data.file.length} déjà postulées
      </p>

      <div className="progress">
        <div style={{ width: `${data.file.length ? (index / data.file.length) * 100 : 100}%` }} />
      </div>
      <p className="small">
        {Math.min(index, data.file.length)} / {data.file.length}
      </p>

      {fini ? (
        <p className="center">✅ Terminé, toutes les offres éligibles ont été traitées.</p>
      ) : (
        <div className="offre">
          <div className="offre-head">
            <div>
              <h3>{o.intitule}</h3>
              <p className="muted">{o.entreprise} · {o.lieu}</p>
              <div className="tags">
                {o.contrat && <span className="tag">{o.contrat}</span>}
                <span className="tag">{o.salaire || "Salaire non indiqué"}</span>
              </div>
            </div>
          </div>
          <div className="offre-body">
            <p className="clamp">{o.description}</p>
            <div className="actions">
              <button className="btn btn-primary" onClick={postuler}>Postuler et suivante →</button>
              <button className="btn btn-ghost" onClick={() => setIndex(index + 1)}>Passer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
