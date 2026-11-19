import type { ThemeOptions } from "@mui/material/styles";

export type BaguetteId = "naturel" | "crocodile";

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
    id: "naturel",
    label: "Naturel",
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
    id: "crocodile",
    label: "Crocodile",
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

export const DEFAULT_BAGUETTE_ID: BaguetteId = "naturel";

export function getBaguettePalette(id: BaguetteId): BaguettePalette {
  return (
    BAGUETTE_PALETTES.find((p) => p.id === id) ??
    BAGUETTE_PALETTES.find((p) => p.id === DEFAULT_BAGUETTE_ID) ??
    BAGUETTE_PALETTES[0]
  );
}
