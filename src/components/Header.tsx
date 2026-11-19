import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { THEME_META } from "../theme";
import type { ThemeId } from "../theme";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import KeyOffIcon from "@mui/icons-material/KeyOff";
import logoWhite from "../assets/logo-white.png";
import { getRateLimit, getToken, setToken, subscribeRateLimit } from "../api/github";

export default function Header({ themeId, onThemeChange }: {
  themeId: ThemeId;
  onThemeChange: (id: ThemeId) => void;
}) {
  const [rate, setRate] = useState(getRateLimit());
  const [q, setQ] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draftToken, setDraftToken] = useState("");
  const [hasToken, setHasToken] = useState(!!getToken());
  const navigate = useNavigate();

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => subscribeRateLimit(() => setRate(getRateLimit())), []);

  const low = rate.remaining !== null && rate.remaining <= (rate.authenticated ? 500 : 10);

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = q.trim();
    if (value) navigate(`/${value}`);
  }

  function saveToken() {
    setToken(draftToken);
    setHasToken(!!draftToken.trim());
    setDialogOpen(false);
  }

  function removeToken() {
    setToken("");
    setHasToken(false);
    setDraftToken("");
    setDialogOpen(false);
  }

  function openDialog() {
    setDraftToken("");
    setDialogOpen(true);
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
          ? `API : ${rate.remaining}/${rate.limit} req${rate.authenticated ? " 🔒" : ""}`
          : "API GitHub · 2026-03-10"}
      </span>

      <span className="clock-pill" aria-label="Heure locale">
        🕒 {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </span>

      <ToggleButtonGroup
        size="small"
        exclusive
        value={themeId}
        onChange={(_, v) => v && onThemeChange(v)}
        aria-label="Thème de l'interface"
        sx={{ ml: 0.5 }}
      >
        {THEME_META.map((t) => (
          <ToggleButton key={t.id} value={t.id} aria-label={`Thème ${t.label}`} sx={{ px: 1.3, gap: 1 }}>
            <Box
              component="span"
              sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: t.dot }}
            />
            {t.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Tooltip title={hasToken ? "Gérer votre token GitHub (actif)" : "Ajouter un token GitHub (5 000 req/h)"}>
        <IconButton size="small" onClick={openDialog} color={hasToken ? "success" : "default"} aria-label="Token GitHub">
          {hasToken ? <VpnKeyIcon fontSize="small" /> : <KeyOffIcon fontSize="small" />}
        </IconButton>
      </Tooltip>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Token GitHub</DialogTitle>
        <DialogContent>
          <DialogContentText component="div" sx={{ mb: 2 }}>
            <Box component="p" sx={{ mt: 0, mb: 1 }}>
              Collez un <strong>Personal Access Token</strong> pour passer de <strong>60</strong> à{" "}
              <strong>5 000 requêtes/h</strong> (et accéder à vos dépôts privés si le token les couvre).
            </Box>
            <Box component="p" sx={{ m: 0 }}>
              Créez-le sur{" "}
              <Box
                component="a"
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noreferrer"
                sx={{ color: "primary.main" }}
              >
                github.com/settings/personal-access-tokens/new
              </Box>{" "}
              avec l'option <em>Public Repositories (read-only)</em>. Il est stocké <strong>uniquement dans votre
              navigateur</strong> (localStorage), jamais envoyé ailleurs qu'à api.github.com.
            </Box>
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            type="password"
            label={hasToken ? "Nouveau token (remplace l'actuel)" : "Collez votre token ici"}
            placeholder="github_pat_… ou ghp_…"
            value={draftToken}
            onChange={(e) => setDraftToken(e.target.value)}
            helperText={hasToken ? "Un token est actif. Utilisez « Retirer » pour le désactiver." : "Sans token : 60 req/h."}
            sx={{ mb: 1 }}
          />
        </DialogContent>
        <DialogActions>
          {hasToken && <Button color="error" onClick={removeToken}>Retirer le token</Button>}
          <Button onClick={() => setDialogOpen(false)}>Annuler</Button>
          <Button variant="contained" onClick={saveToken} disabled={!draftToken.trim()}>
            Enregistrer
          </Button>
        </DialogActions>
      </Dialog>
    </header>
  );
}
