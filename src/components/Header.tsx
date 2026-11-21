import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import Chip from "@mui/material/Chip";
import KeyOffIcon from "@mui/icons-material/KeyOff";
import { BaguetteClockIcon, BaguetteLockIcon } from "../theme";
import logoWhite from "../assets/logo-white.png";
import { getRateLimit, getToken, setToken, subscribeRateLimit } from "../api/github";

export default function Header() {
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
    <header className="sticky top-0 z-20 flex items-center gap-4 px-7 py-4 border-b border-line bg-sunken">
      <Link to="/" className="font-extrabold text-[21px] tracking-wide text-fg flex items-center gap-2 no-underline hover:opacity-85">
        <img src={logoWhite} alt="Gitdab" className="h-[46px] w-auto block" />
      </Link>

      <form onSubmit={submit}>
        <TextField
          placeholder="Explorer un utilisateur, une organisation ou un dépôt…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Recherche"
          variant="outlined"
          size="small"
          sx={{ width: 300, "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
        />
      </form>

      <Button
        component={Link}
        to="/chat"
        size="small"
        variant="outlined"
        sx={{ borderRadius: 2, textTransform: "none" }}
      >
        Chat IA
      </Button>

      <Chip
        icon={<BaguetteLockIcon fontSize="small" />}
        size="small"
        variant="outlined"
        color={rate.remaining === null ? "default" : low ? "error" : "default"}
        label={rate.remaining !== null ? `API : ${rate.remaining}/${rate.limit} req` : "API GitHub · 2026-03-10"}
        sx={{ ml: "auto", borderRadius: 999 }}
      />

      <Chip
        icon={<BaguetteClockIcon fontSize="small" />}
        size="small"
        variant="outlined"
        aria-label="Heure locale"
        label={now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        sx={{ borderRadius: 999, "& .MuiChip-label": { fontVariantNumeric: "tabular-nums", fontFamily: "ui-monospace, Menlo, monospace" } }}
      />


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
