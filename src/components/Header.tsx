import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import logoWhite from "../assets/logo-white.png";
import { getRateLimit, subscribeRateLimit } from "../api/github";

export default function Header() {
  const [rate, setRate] = useState(getRateLimit());
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  useEffect(() => subscribeRateLimit(() => setRate(getRateLimit())), []);

  const low = rate.remaining !== null && rate.remaining <= 10;

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = q.trim();
    if (value) navigate(`/${value}`);
  }

  return (
    <header className="site-header">
      <Link to="/" className="logo">
        <img src={logoWhite} alt="Gitdab" className="logo-img" />
      </Link>

      <form onSubmit={submit}>
        <input
          placeholder="Explorer un utilisateur, une organisation ou un dépôt…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 300 }}
          aria-label="Recherche"
        />
      </form>

      <span className={rate.remaining !== null ? `rate-pill${low ? " warn" : ""}` : "rate-pill"}>
        {rate.remaining !== null
          ? `API : ${rate.remaining}/${rate.limit} requêtes restantes`
          : "API GitHub · 2026-03-10"}
      </span>
    </header>
  );
}
