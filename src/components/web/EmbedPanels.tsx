import { useState } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import ListSubheader from "@mui/material/ListSubheader";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";

type WebSource = { name: string; url: string };

const AI_SOURCES: WebSource[] = [
  { name: "Claude", url: "https://claude.ai/new" },
  { name: "Mistral", url: "https://chat.mistral.ai/chat" },
];

const HOSTING_GROUPS: { label: string; sites: WebSource[] }[] = [
  {
    label: "1. Frontend & sites statiques",
    sites: [
      { name: "Vercel", url: "https://vercel.com" },
      { name: "Netlify", url: "https://www.netlify.com" },
      { name: "Cloudflare Pages", url: "https://pages.cloudflare.com" },
      { name: "GitHub Pages", url: "https://pages.github.com" },
      { name: "GitLab Pages", url: "https://docs.gitlab.com/ee/user/project/pages/" },
      { name: "Firebase Hosting", url: "https://firebase.google.com/products/hosting" },
      { name: "AWS Amplify", url: "https://aws.amazon.com/amplify/" },
      { name: "Surge", url: "https://surge.sh" },
      { name: "Deno Deploy", url: "https://deno.com/deploy" },
    ],
  },
  {
    label: "2. Full-stack, Backend & PaaS",
    sites: [
      { name: "Render", url: "https://render.com" },
      { name: "Railway", url: "https://railway.com" },
      { name: "Fly.io", url: "https://fly.io" },
      { name: "DigitalOcean App Platform", url: "https://www.digitalocean.com/products/app-platform" },
      { name: "Heroku", url: "https://www.heroku.com" },
      { name: "Koyeb", url: "https://www.koyeb.com" },
      { name: "Northflank", url: "https://northflank.com" },
      { name: "Qovery", url: "https://www.qovery.com" },
      { name: "Clever Cloud", url: "https://www.clever-cloud.com" },
      { name: "Scalingo", url: "https://scalingo.com" },
      { name: "Google Cloud Run", url: "https://cloud.google.com/run" },
      { name: "Azure App Service", url: "https://azure.microsoft.com/products/app-service" },
    ],
  },
  {
    label: "3. Auto-hébergement open source",
    sites: [
      { name: "Coolify", url: "https://coolify.io" },
      { name: "Dokploy", url: "https://dokploy.com" },
      { name: "CapRover", url: "https://caprover.com" },
    ],
  },
];

function framePaper(title: string, children: React.ReactNode) {
  return (
    <Paper
      elevation={0}
      sx={{
        width: "100%",
        height: 480,
        display: "flex",
        flexDirection: "column",
        border: "1px solid #262d38",
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "rgba(8, 12, 20, 0.98)",
        backgroundImage: "none",
        boxShadow: "0 14px 40px rgba(0, 0, 0, 0.5)",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.25,
          py: 0.9,
          borderBottom: "1px solid #262d38",
          background: "linear-gradient(90deg, rgba(88, 166, 255, 0.14), rgba(163, 113, 247, 0.1) 60%, rgba(210, 153, 34, 0.06))",
        }}
      >
        <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, flex: 1, minWidth: 0 }}>
          {title}
        </Typography>
      </Box>
      {children}
    </Paper>
  );
}

function iframeNote(url: string) {
  return (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{ px: 1.25, py: 0.4, display: "flex", alignItems: "center", gap: 0.5, borderTop: "1px solid #262d38" }}
    >
      certains sites interdisent l'iframe (X-Frame-Options) :
      <Box
        component="a"
        href={url}
        target="_blank"
        rel="noreferrer"
        sx={{ color: "#58a6ff", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 0.25 }}
      >
        ouvrir <OpenInNewIcon sx={{ fontSize: 12 }} />
      </Box>
    </Typography>
  );
}

export function AiConnectorPanel() {
  const [ai, setAi] = useState<WebSource | null>(null);

  return framePaper(
    "Connecteur IA",
    <>
      <Box sx={{ display: "flex", gap: 1, px: 1.25, py: 1 }}>
        {AI_SOURCES.map((s) => (
          <Button
            key={s.name}
            size="small"
            variant={ai?.name === s.name ? "contained" : "outlined"}
            disableElevation
            onClick={() => setAi(s.name === ai?.name ? null : s)}
            sx={{
              px: 1.5,
              fontSize: 12,
              fontWeight: 700,
              borderColor: "#58a6ff",
              color: ai?.name === s.name ? "#050b14" : "#58a6ff",
              bgcolor: ai?.name === s.name ? "#58a6ff" : "transparent",
              "&:hover": {
                borderColor: "#79b8ff",
                color: ai?.name === s.name ? "#050b14" : "#79b8ff",
                bgcolor: ai?.name === s.name ? "#79b8ff" : "rgba(88, 166, 255, 0.12)",
              },
            }}
          >
            {s.name}
          </Button>
        ))}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {ai ? (
          <Box
            component="iframe"
            src={ai.url}
            title={ai.name}
            sx={{ width: "100%", height: "100%", border: 0, bgcolor: "#0d1117" }}
          />
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ px: 1.5, py: 3 }}>
            choisis un assistant (Claude ou Mistral) pour afficher son site.
          </Typography>
        )}
      </Box>
      {ai && iframeNote(ai.url)}
    </>
  );
}

export function HostingPanel() {
  const [site, setSite] = useState<WebSource | null>(null);

  return framePaper(
    "Déploiement · choix de l'hébergeur",
    <>
      <Box sx={{ px: 1.25, py: 1 }}>
        <Select<string>
          size="small"
          fullWidth
          displayEmpty
          value={site?.name ?? ""}
          onChange={(e) => setSite(HOSTING_GROUPS.flatMap((g) => g.sites).find((s) => s.name === e.target.value) ?? null)}
          renderValue={(v) => (
            <Typography component="span" variant="body2" sx={{ color: v ? "text.primary" : "text.secondary" }}>
              {v ? v : "choisir un site…"}
            </Typography>
          )}
          sx={{
            bgcolor: "#0d1117",
            fontSize: 13,
            "& .MuiOutlinedInput-notchedOutline": { borderColor: "#30363d" },
            "& .MuiSvgIcon-root": { color: "#8b949e" },
          }}
          MenuProps={{ slotProps: { paper: { sx: { bgcolor: "#0d1117", maxHeight: 380 } } } }}
        >
          <ListSubheader sx={{ bgcolor: "#161b22", color: "#58a6ff", fontSize: 12, fontWeight: 700, lineHeight: "28px" }}>
            {HOSTING_GROUPS[0].label}
          </ListSubheader>
          {HOSTING_GROUPS[0].sites.map((s) => (
            <MenuItem key={s.name} value={s.name} sx={{ fontSize: 13 }}>{s.name}</MenuItem>
          ))}
          <ListSubheader sx={{ bgcolor: "#161b22", color: "#58a6ff", fontSize: 12, fontWeight: 700, lineHeight: "28px" }}>
            {HOSTING_GROUPS[1].label}
          </ListSubheader>
          {HOSTING_GROUPS[1].sites.map((s) => (
            <MenuItem key={s.name} value={s.name} sx={{ fontSize: 13 }}>{s.name}</MenuItem>
          ))}
          <ListSubheader sx={{ bgcolor: "#161b22", color: "#58a6ff", fontSize: 12, fontWeight: 700, lineHeight: "28px" }}>
            {HOSTING_GROUPS[2].label}
          </ListSubheader>
          {HOSTING_GROUPS[2].sites.map((s) => (
            <MenuItem key={s.name} value={s.name} sx={{ fontSize: 13 }}>{s.name}</MenuItem>
          ))}
        </Select>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {site ? (
          <Box
            component="iframe"
            src={site.url}
            title={site.name}
            sx={{ width: "100%", height: "100%", border: 0, bgcolor: "#0d1117" }}
          />
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ px: 1.5, py: 3 }}>
            choisis un hébergeur dans la liste pour afficher son site.
          </Typography>
        )}
      </Box>
      {site && iframeNote(site.url)}
    </>
  );
}
