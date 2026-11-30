import { useEffect, useRef, useState } from "react";

const post = (url, body) =>
  fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  }).then(async (r) => {
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
    return d;
  });

/** Machine Ubuntu distante : écran en direct, clavier, et pilotage du bot France Travail. */
export default function MachinePage() {
  const [auth, setAuth] = useState(null); // null = chargement
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [st, setSt] = useState({ running: false, logs: [], bot: "arrêté", url: "" });
  const [frame, setFrame] = useState(0);
  const [texte, setTexte] = useState("");
  const [bot, setBot] = useState({ q: "serveur", lieu: "78D", max: 20, mode: "dry-run", cv: "" });
  const [fichiers, setFichiers] = useState([]);

  const chargerBureau = (opts) =>
    fetch("/api/vm/bureau", { credentials: "same-origin", ...opts })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
        setFichiers(d.fichiers || []);
        const pdf = (d.fichiers || []).find((f) => /\.(pdf|docx?|odt)$/i.test(f.nom));
        setBot((b) => (b.cv || !pdf ? b : { ...b, cv: pdf.nom }));
      })
      .catch((e) => setErr(e.message));
  const logsRef = useRef(null);

  useEffect(() => {
    fetch("/api/vm/check", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => setAuth(d))
      .catch(() => setAuth({ ok: false, configured: false }));
  }, []);

  // Rafraîchit l'état et l'écran
  useEffect(() => {
    if (!auth?.ok) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch("/api/vm/status", { credentials: "same-origin" });
        if (r.ok && alive) setSt(await r.json());
      } catch {}
      if (alive) setFrame((f) => f + 1);
    };
    tick();
    const id = setInterval(tick, 900);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [auth?.ok]);

  useEffect(() => {
    if (auth?.ok) chargerBureau();
  }, [auth?.ok]);

  useEffect(() => {
    if (logsRef.current) logsRef.current.scrollTop = logsRef.current.scrollHeight;
  }, [st.logs?.length]);

  const cmd = (body) => post("/api/vm/cmd", body).catch((e) => setErr(e.message));

  if (auth === null) return <main className="page center muted">Chargement…</main>;

  if (!auth.ok) {
    return (
      <main className="page">
        <form
          className="login-card"
          style={{ margin: "2rem auto" }}
          onSubmit={(e) => {
            e.preventDefault();
            post("/api/vm/login", { password: pwd })
              .then(() => setAuth({ ok: true, configured: true }))
              .catch((e) => setErr(e.message));
          }}
        >
          <h2>Machine Ubuntu</h2>
          {!auth.configured && <div className="alert">Ajoute VM_PASSWORD dans Render pour activer la machine.</div>}
          {err && <div className="alert">{err}</div>}
          <input type="password" placeholder="Mot de passe machine" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          <button className="btn btn-primary">Entrer</button>
        </form>
      </main>
    );
  }

  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    cmd({ cmd: "click", x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  };

  const botActif = st.bot !== "arrêté";

  return (
    <main className="page machine">
      {err && (
        <div className="alert" onClick={() => setErr("")}>
          {err}
        </div>
      )}

      <div className="bar">
        <span className={st.running ? "dot on" : "dot"} /> {st.running ? "Ubuntu · Chromium allumé" : "Machine éteinte"}
        <button
          className={st.running ? "btn btn-ghost" : "btn btn-primary"}
          onClick={() => post("/api/vm/power", { on: !st.running }).catch((e) => setErr(e.message))}
        >
          {st.running ? "Éteindre" : "Allumer"}
        </button>
      </div>

      {st.running && (
        <>
          <div className="urlbar">
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "back" })}>←</button>
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "reload" })}>⟳</button>
            <span className="small muted ellipsis">{st.url}</span>
          </div>

          <div className="screen" onClick={tap}>
            <img src={`/api/vm/screen.jpg?f=${frame}`} alt="Écran de la machine" draggable={false} />
          </div>

          <div className="keys">
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "scroll", dy: -600 })}>▲</button>
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "scroll", dy: 600 })}>▼</button>
            <input placeholder="Texte à taper" value={texte} onChange={(e) => setTexte(e.target.value)} />
            <button
              className="btn btn-primary"
              onClick={() => {
                cmd({ cmd: "type", text: texte });
                setTexte("");
              }}
            >
              Taper
            </button>
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "key", key: "Backspace" })}>⌫</button>
            <button className="btn btn-ghost" onClick={() => cmd({ cmd: "key", key: "Enter" })}>↵</button>
          </div>

          <div className="file">
            <div className="file-head">
              <strong>Bot France Travail</strong>
              <span className="small muted">{st.bot}</span>
            </div>
            <div className="search">
              <input placeholder="Mots-clés" value={bot.q} onChange={(e) => setBot({ ...bot, q: e.target.value })} />
              <input className="dep" placeholder="Lieu (78D)" value={bot.lieu} onChange={(e) => setBot({ ...bot, lieu: e.target.value })} />
              <input className="dep" type="number" min="1" max="100" value={bot.max} onChange={(e) => setBot({ ...bot, max: e.target.value })} />
              <select value={bot.cv} onChange={(e) => setBot({ ...bot, cv: e.target.value })}>
                <option value="">CV de mon espace France Travail</option>
                {fichiers.map((f) => (
                  <option key={f.nom} value={f.nom}>📄 {f.nom}</option>
                ))}
              </select>
              <select value={bot.mode} onChange={(e) => setBot({ ...bot, mode: e.target.value })}>
                <option value="dry-run">Test (n'envoie rien)</option>
                <option value="auto">Auto (envoie)</option>
              </select>
              {botActif ? (
                <button className="btn btn-ghost" onClick={() => cmd({ cmd: "bot_stop" })}>Stop</button>
              ) : (
                <button className="btn btn-primary" onClick={() => cmd({ cmd: "bot", ...bot })}>Lancer</button>
              )}
            </div>
            <p className="small muted">Connecte-toi d'abord à ton espace candidat sur l'écran ci-dessus. Formation et sous-SMIC exclus.</p>
          </div>
        </>
      )}

      <div className="file">
        <div className="file-head">
          <strong>🖥️ Bureau</strong>
          <label className="btn btn-ghost">
            Ajouter un CV
            <input
              type="file"
              accept=".pdf,.doc,.docx,.odt"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const fd = new FormData();
                fd.append("file", f);
                chargerBureau({ method: "POST", body: fd });
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {fichiers.length ? (
          <ul className="bureau">
            {fichiers.map((f) => (
              <li key={f.nom}>
                <span>📄 {f.nom}</span>
                <span className="small muted">{Math.round(f.taille / 1024)} Ko</span>
                <button
                  className="link"
                  onClick={() =>
                    fetch(`/api/vm/bureau?nom=${encodeURIComponent(f.nom)}`, {
                      method: "DELETE",
                      credentials: "same-origin",
                    }).then(() => chargerBureau())
                  }
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">Bureau vide.</p>
        )}
      </div>

      <pre className="logs" ref={logsRef}>{(st.logs || []).join("\n") || "Aucun journal."}</pre>
    </main>
  );
}
