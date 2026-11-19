import type { ThemeOptions } from "@mui/material/styles";

export type BaguetteId =
  | "clair"
  | "sombre"
  | "nord"
  | "balmain"
  | "goyard"
  | "lacoste";

export type BaguetteScheme = "light" | "dark";

export interface BaguettePalette {
  id: BaguetteId;
  label: string;
  dot: string;
  scheme: BaguetteScheme;
  vars: Record<string, string>;
  mui: ThemeOptions;
}

export const BAGUETTE_PALETTES: BaguettePalette[] = [
  {
    id: "clair",
    label: "Clair",
    dot: "#0071e3",
    scheme: "light",
    vars: {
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
    mui: {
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
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
  {
    id: "sombre",
    label: "Sombre",
    dot: "#2f81f7",
    scheme: "dark",
    vars: {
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
    mui: {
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
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
  {
    id: "nord",
    label: "Nord",
    dot: "#88c0d0",
    scheme: "dark",
    vars: {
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
    mui: {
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
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
  {
    id: "balmain",
    label: "Balmain",
    dot: "#c9a227",
    scheme: "dark",
    vars: {
      "--bg": "#0a0a0a",
      "--bg-inset": "#060606",
      "--bg-raise": "#161412",
      "--border": "#332e26",
      "--border-soft": "#262219",
      "--text": "#f5f0e6",
      "--text-dim": "#a89a7a",
      "--accent": "#c9a227",
      "--green": "#3f6b4f",
      "--green-text": "#8fae72",
      "--red": "#8e2f38",
      "--merged": "#6d4a7c",
      "--shadow": "0 10px 28px rgba(0, 0, 0, 0.7)",
    },
    mui: {
      palette: {
        mode: "dark",
        primary: { main: "#c9a227", contrastText: "#0a0a0a" },
        success: { main: "#8fae72", contrastText: "#1a1408" },
        error: { main: "#b3535d" },
        background: { default: "#0a0a0a", paper: "rgba(22, 20, 18, 0.94)" },
        divider: "#332e26",
        text: { primary: "#f5f0e6", secondary: "#a89a7a" },
      },
      shape: { borderRadius: 18 },
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
  {
    id: "goyard",
    label: "Goyard",
    dot: "#9a7b4f",
    scheme: "light",
    vars: {
      "--bg": "#f5efe3",
      "--bg-inset": "#ece4d3",
      "--bg-raise": "#fffdf7",
      "--border": "#d9c9a8",
      "--border-soft": "#e6dbbe",
      "--text": "#2b2118",
      "--text-dim": "#7a6a52",
      "--accent": "#9a7b4f",
      "--green": "#3d6b4f",
      "--green-text": "#2e5a41",
      "--red": "#a63d40",
      "--merged": "#7d5ba6",
      "--shadow": "0 1px 3px rgba(43, 33, 24, 0.08), 0 10px 28px rgba(43, 33, 24, 0.1)",
    },
    mui: {
      palette: {
        mode: "light",
        primary: { main: "#9a7b4f", contrastText: "#fffdf7" },
        success: { main: "#3d6b4f" },
        error: { main: "#a63d40" },
        background: { default: "#f5efe3", paper: "#fffdf7" },
        divider: "#d9c9a8",
        text: { primary: "#2b2118", secondary: "#7a6a52" },
      },
      shape: { borderRadius: 18 },
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
  {
    id: "lacoste",
    label: "Lacoste",
    dot: "#0b6b46",
    scheme: "light",
    vars: {
      "--bg": "#fafcfb",
      "--bg-inset": "#eef3f0",
      "--bg-raise": "#ffffff",
      "--border": "#d7e2da",
      "--border-soft": "#e2ebe5",
      "--text": "#17251f",
      "--text-dim": "#5d7268",
      "--accent": "#0b6b46",
      "--green": "#1f8a5f",
      "--green-text": "#0b6b46",
      "--red": "#c0392b",
      "--merged": "#6b4fa0",
      "--shadow": "0 1px 3px rgba(23, 37, 31, 0.06), 0 10px 28px rgba(23, 37, 31, 0.08)",
    },
    mui: {
      palette: {
        mode: "light",
        primary: { main: "#0b6b46" },
        success: { main: "#1f8a5f" },
        error: { main: "#c0392b" },
        background: { default: "#fafcfb", paper: "#ffffff" },
        divider: "#d7e2da",
        text: { primary: "#17251f", secondary: "#5d7268" },
      },
      shape: { borderRadius: 12 },
      typography: {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        fontSize: 13,
      },
      components: { MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } } },
    },
  },
];

export const DEFAULT_BAGUETTE_ID: BaguetteId = "sombre";

export function getBaguettePalette(id: BaguetteId): BaguettePalette {
  return BAGUETTE_PALETTES.find((p) => p.id === id) ?? BAGUETTE_PALETTES[1];
}
