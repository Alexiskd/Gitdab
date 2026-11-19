import { createContext, useContext } from "react";
import { createTheme } from "@mui/material/styles";
import type { Theme } from "@mui/material/styles";

export type ThemeId = "clair" | "sombre" | "nord";
export const THEME_IDS: ThemeId[] = ["clair", "sombre", "nord"];

export const THEME_META: { id: ThemeId; label: string; dot: string }[] = [
  { id: "clair", label: "Clair", dot: "#0071e3" },
  { id: "sombre", label: "Sombre", dot: "#2f81f7" },
  { id: "nord", label: "Nord", dot: "#88c0d0" },
];

const STORAGE_KEY = "gitdab_theme";

const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';

const CSS_VARS: Record<ThemeId, Record<string, string>> = {
  clair: {
    "--bg": "#fafafa",
    "--bg-inset": "#f2f2f6",
    "--bg-raise": "#ffffff",
    "--border": "#e3e3e8",
    "--border-soft": "#ebebf0",
    "--text": "#1d1d1f",
    "--text-dim": "#6e6e73",
    "--accent": "#0071e3",
    "--green": "#30d158",
    "--green-text": "#248a3d",
    "--red": "#ff3b30",
    "--merged": "#af52de",
    "--shadow": "0 1px 3px rgba(0, 0, 0, 0.06), 0 10px 28px rgba(0, 0, 0, 0.07)",
  },
  sombre: {
    "--bg": "#0d1117",
    "--bg-inset": "#010409",
    "--bg-raise": "#161b22",
    "--border": "#30363d",
    "--border-soft": "#21262d",
    "--text": "#e6edf3",
    "--text-dim": "#8b949e",
    "--accent": "#2f81f7",
    "--green": "#238636",
    "--green-text": "#3fb950",
    "--red": "#da3633",
    "--merged": "#8250df",
    "--shadow": "0 10px 28px rgba(1, 4, 9, 0.55)",
  },
  nord: {
    "--bg": "#2e3440",
    "--bg-inset": "#242933",
    "--bg-raise": "#3b4252",
    "--border": "#4c566a",
    "--border-soft": "#434c5e",
    "--text": "#eceff4",
    "--text-dim": "#aab6cd",
    "--accent": "#88c0d0",
    "--green": "#a3be8c",
    "--green-text": "#a3be8c",
    "--red": "#d08770",
    "--merged": "#b48ead",
    "--shadow": "0 10px 28px rgba(36, 41, 51, 0.6)",
  },
};

const MUI_PALETTES: Record<ThemeId, Parameters<typeof createTheme>[0]> = {
  clair: {
    palette: {
      mode: "light",
      primary: { main: "#0071e3" },
      success: { main: "#30d158" },
      error: { main: "#ff3b30" },
      background: { default: "#fafafa", paper: "#ffffff" },
      divider: "#e3e3e8",
      text: { primary: "#1d1d1f", secondary: "#6e6e73" },
    },
    shape: { borderRadius: 14 },
    typography: { fontFamily: FONT_FAMILY, fontSize: 13 },
    components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
  },
  sombre: {
    palette: {
      mode: "dark",
      primary: { main: "#2f81f7" },
      success: { main: "#3fb950" },
      error: { main: "#f85149" },
      background: { default: "#0d1117", paper: "rgba(13, 17, 23, 0.94)" },
      divider: "#30363d",
      text: { primary: "#e6edf3", secondary: "#8b949e" },
    },
    shape: { borderRadius: 10 },
    typography: { fontFamily: FONT_FAMILY, fontSize: 13 },
    components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
  },
  nord: {
    palette: {
      mode: "dark",
      primary: { main: "#88c0d0", contrastText: "#242933" },
      success: { main: "#a3be8c", contrastText: "#242933" },
      error: { main: "#bf616a" },
      background: { default: "#2e3440", paper: "rgba(36, 41, 51, 0.94)" },
      divider: "#4c566a",
      text: { primary: "#eceff4", secondary: "#aab6cd" },
    },
    shape: { borderRadius: 12 },
    typography: { fontFamily: FONT_FAMILY, fontSize: 13 },
    components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
  },
};

const muiCache = new Map<ThemeId, Theme>();

export function buildMuiTheme(id: ThemeId): Theme {
  const cached = muiCache.get(id);
  if (cached) return cached;
  const theme = createTheme(MUI_PALETTES[id]);
  muiCache.set(id, theme);
  return theme;
}

export function applyThemeVars(id: ThemeId) {
  const vars = CSS_VARS[id];
  for (const [k, v] of Object.entries(vars)) {
    document.documentElement.style.setProperty(k, v);
  }
  document.documentElement.style.colorScheme = id === "clair" ? "light" : "dark";
  document.documentElement.dataset.theme = id;
}

export function initialThemeId(): ThemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (stored && THEME_IDS.includes(stored)) return stored;
  } catch {
    /* stockage indisponible */
  }
  return "sombre";
}

export function persistThemeId(id: ThemeId) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* stockage indisponible */
  }
}

export const ThemeContext = createContext<ThemeId>("sombre");

export const useAppTheme = () => useContext(ThemeContext);
