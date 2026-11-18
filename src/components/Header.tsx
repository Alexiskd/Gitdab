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
import KeyOffIcon from "@mui/icons-material/KeyOff";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import InputLabel from "@mui/material/InputLabel";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import logoWhite from "../assets/logo-white.png";
import { getRateLimit, getToken, setToken, subscribeRateLimit } from "../api/github";
import { AI_PROVIDERS, aiComplete, getAiKey, getAiProvider, getProvider, setAiKey, setAiProvider } from "../api/ai";
import type { AiProviderId } from "../api/ai";

export default function Header() {
  const [rate, setRate] = useState(getRateLimit());
  const [q, setQ] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draftToken, setDraftToken] = useState("");
  const [hasToken, setHasToken] = useState(!!getToken());
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiProvider, setAiProviderState] = useState<AiProviderId>(getAiProvider() || "mistral");
  const [aiKeyDraft, setAiKeyDraft] = useState("");
  const [hasAi, setHasAi] = useState(!!getAiKey());
  const [aiTest, setAiTest] = useState<{ state: "idle" | "loading" | "ok" | "error"; msg: string }>({
    state: "idle",
    msg: "",
  });
  const navigate = useNavigate();

  const currentProvider = getProvider(aiProvider) ?? AI_PROVIDERS[0];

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

  function openAiDialog() {
    setAiKeyDraft("");
    setAiTest({ state: "idle", msg: "" });
    setAiDialogOpen(true);
  }

  function saveAiKey() {
    setAiProvider(aiProvider);
    setAiKey(aiKeyDraft);
    setHasAi(!!aiKeyDraft.trim() || !!getAiKey());
    setAiDialogOpen(false);
  }

  function removeAiKey() {
    setAiKey("");
    setHasAi(false);
    setAiKeyDraft("");
  }

  async function testAiKey() {
    setAiTest({ state: "loading", msg: "" });
    try {
      const reply = await aiComplete([{ role: "user", content: "Réponds uniquement : OK" }], {
        provider: aiProvider,
        key: aiKeyDraft.trim() || getAiKey(),
      });
      setAiTest({ state: "ok", msg: `Le modèle répond : ${reply.slice(0, 80)}` });
    } catch (e) {
      setAiTest({ state: "error", msg: e instanceof Error ? e.message : "Test impossible" });
    }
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
          ? `API : ${rate.remaining}/${rate.limit} req${rate.authenticated ? " 🔑" : ""}`
          : "API GitHub · 2026-03-10"}
      </span>

      <span className="clock-pill" aria-label="Heure locale">
        🕐 {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </span>

      <Tooltip title={hasToken ? "Gérer votre token GitHub (actif)" : "Ajouter un token GitHub (5 000 req/h)"}>
        <IconButton size="small" onClick={openDialog} color={hasToken ? "success" : "default"} aria-label="Token GitHub">
          {hasToken ? <VpnKeyIcon fontSize="small" /> : <KeyOffIcon fontSize="small" />}
        </IconButton>
      </Tooltip>

      <Tooltip
        title={hasAi ? `IA active : ${getProvider(getAiProvider() ?? "")?.label ?? "—"} · gérer` : "Ajouter une clé API IA (Mistral, OpenAI, DeepSeek, Claude, Gemini)"}
      >
        <IconButton size="small" onClick={openAiDialog} color={hasAi ? "success" : "default"} aria-label="Clé API IA">
          <AutoAwesomeIcon fontSize="small" />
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

      <Dialog open={aiDialogOpen} onClose={() => setAiDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Clé API IA</DialogTitle>
        <DialogContent>
          <DialogContentText component="div" sx={{ mb: 2 }}>
            <Box component="p" sx={{ mt: 0, mb: 1 }}>
              Choisissez un fournisseur et collez votre clé API. Elle est stockée <strong>uniquement dans votre
              navigateur</strong> (localStorage) et n'est envoyée <strong>qu'au fournisseur choisi</strong>.
            </Box>
          </DialogContentText>
          <InputLabel id="ai-provider-label" sx={{ fontSize: 13, mb: 0.5 }}>
            Fournisseur
          </InputLabel>
          <Select
            labelId="ai-provider-label"
            fullWidth
            value={aiProvider}
            onChange={(e) => {
              setAiProviderState(e.target.value as AiProviderId);
              setAiTest({ state: "idle", msg: "" });
            }}
            size="small"
            sx={{ mb: 2 }}
          >
            {AI_PROVIDERS.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.label}
              </MenuItem>
            ))}
          </Select>
          <TextField
            autoFocus
            fullWidth
            type="password"
            label={hasAi ? `Nouvelle clé (remplace la clé ${getProvider(getAiProvider() ?? "")?.label ?? ""})` : `Clé API ${currentProvider.label}`}
            placeholder={currentProvider.keyHint}
            value={aiKeyDraft}
            onChange={(e) => {
              setAiKeyDraft(e.target.value);
              setAiTest({ state: "idle", msg: "" });
            }}
            helperText={
              hasAi
                ? "Une clé est active. Utilisez « Retirer » pour la désactiver."
                : "Modèle par défaut : " + currentProvider.defaultModel
            }
            sx={{ mb: 1 }}
          />
          <Box component="p" sx={{ m: 0, fontSize: 13 }}>
            Obtenez une clé sur{" "}
            <Box
              component="a"
              href={currentProvider.keyUrl}
              target="_blank"
              rel="noreferrer"
              sx={{ color: "primary.main" }}
            >
              {currentProvider.keyUrl.replace(/^https:\/\//, "")}
            </Box>
            .
          </Box>
          {aiTest.state !== "idle" && (
            <Box
              component="p"
              sx={{
                m: 0,
                mt: 1.5,
                fontSize: 13,
                color: aiTest.state === "ok" ? "success.main" : aiTest.state === "error" ? "error.main" : "text.secondary",
              }}
            >
              {aiTest.state === "loading" ? "Test en cours…" : aiTest.msg}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {hasAi && <Button color="error" onClick={removeAiKey}>Retirer la clé</Button>}
          <Button onClick={testAiKey} disabled={aiTest.state === "loading" || (!aiKeyDraft.trim() && !hasAi)}>
            Tester
          </Button>
          <Button onClick={() => setAiDialogOpen(false)}>Annuler</Button>
          <Button variant="contained" onClick={saveAiKey} disabled={!aiKeyDraft.trim()}>
            Enregistrer
          </Button>
        </DialogActions>
      </Dialog>
    </header>
  );
}
