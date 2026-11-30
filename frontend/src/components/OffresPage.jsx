import { useEffect, useState } from "react";
import { api } from "../api.js";
import FilePostulation from "./FilePostulation.jsx";

const CONTRATS = [
  ["", "Tous contrats"],
  ["CDI", "CDI"],
  ["CDD", "CDD"],
  ["MIS", "Intérim"],
  ["SAI", "Saisonnier"],
  ["LIB", "Libéral"],
];

export default function OffresPage({ applied, onApply }) {
  const [form, setForm] = useState({ q: "", departement: "", contrat: "" });
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ total: 0, resultats: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);
  const [file, setFile] = useState(false);

  const load = async (p = 0, f = form) => {
    setLoading(true);
    setError("");
    try {
      setData(await api.search({ ...f, page: p }));
      setPage(p);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(0);
  }, []);

  const postuler = (o) => {
    window.open(o.url_postuler || (o.courriel ? `mailto:${o.courriel}` : o.url_ft), "_blank", "noopener");
    onApply(o);
  };

  const pages = Math.ceil(data.total / 30);

  return (
    <main className="page">
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          load(0);
        }}
      >
        <input
          placeholder="Métier, mot-clé (ex. serveur, développeur)"
          value={form.q}
          onChange={(e) => setForm({ ...form, q: e.target.value })}
        />
        <input
          className="dep"
          placeholder="Dépt (ex. 78)"
          value={form.departement}
          onChange={(e) => setForm({ ...form, departement: e.target.value })}
        />
        <select value={form.contrat} onChange={(e) => setForm({ ...form, contrat: e.target.value })}>
          {CONTRATS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" disabled={loading}>
          {loading ? "…" : "Rechercher"}
        </button>
      </form>

      {error && <div className="alert">{error}</div>}
      <div className="bar">
        <p className="muted small">{data.total.toLocaleString("fr-FR")} offre(s)</p>
        <button className="btn btn-primary" disabled={!data.total} onClick={() => setFile(true)}>
          Postuler à toutes
        </button>
      </div>
      <p className="small muted">
        « Postuler à toutes » exclut les offres avec formation ou alternance, et celles payées sous le SMIC.
      </p>

      {file && (
        <FilePostulation filtres={form} applied={applied} onApply={onApply} onClose={() => setFile(false)} />
      )}

      <ul className="offres">
        {data.resultats.map((o) => (
          <li key={o.id} className="offre">
            <div className="offre-head" onClick={() => setOpen(open === o.id ? null : o.id)}>
              <div>
                <h3>{o.intitule}</h3>
                <p className="muted">
                  {o.entreprise} · {o.lieu}
                </p>
                <div className="tags">
                  {o.contrat && <span className="tag">{o.contrat}</span>}
                  {o.salaire && <span className="tag">{o.salaire}</span>}
                  {o.date && <span className="tag">{new Date(o.date).toLocaleDateString("fr-FR")}</span>}
                </div>
              </div>
              <button
                className={applied.has(o.id) ? "btn btn-done" : "btn btn-primary"}
                onClick={(e) => {
                  e.stopPropagation();
                  postuler(o);
                }}
              >
                {applied.has(o.id) ? "✓ Postulé" : "Postuler"}
              </button>
            </div>
            {open === o.id && (
              <div className="offre-body">
                <p>{o.description}</p>
                <a href={o.url_ft} target="_blank" rel="noopener">
                  Voir l'offre sur France Travail ↗
                </a>
              </div>
            )}
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page === 0 || loading} onClick={() => load(page - 1)}>
            ← Précédent
          </button>
          <span>
            Page {page + 1} / {pages}
          </span>
          <button
            className="btn btn-ghost"
            disabled={page + 1 >= pages || loading}
            onClick={() => load(page + 1)}
          >
            Suivant →
          </button>
        </div>
      )}
    </main>
  );
}
