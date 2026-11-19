import { createContext, useContext, useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import type { Theme } from "@mui/material/styles";
import { getBaguettePalette } from "./palettes";
import { BAGUETTE_PALETTES, DEFAULT_BAGUETTE_ID } from "./palettes";
import type { BaguetteId } from "./palettes";

export * from "./icons";

export const THEME_META = BAGUETTE_PALETTES.map(({ id, label, dot }) => ({ id, label, dot }));

export type { BaguetteId, BaguetteScheme, BaguettePalette } from "./palettes";

const DEFAULT_ID: BaguetteId = DEFAULT_BAGUETTE_ID;
const STORAGE_KEY = "baguette_theme";

const muiCache = new Map<BaguetteId, Theme>();

export function buildMuiTheme(id: BaguetteId): Theme {
  const cached = muiCache.get(id);
  if (cached) return cached;
  const theme = createTheme(getBaguettePalette(id).mui);
  muiCache.set(id, theme);
  return theme;
}

export function applyThemeVars(id: BaguetteId) {
  const palette = getBaguettePalette(id);
  for (const [k, v] of Object.entries(palette.vars)) {
    document.documentElement.style.setProperty(k, v);
  }
  document.documentElement.style.colorScheme = palette.scheme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = palette.id;
}

export function initialThemeId(): BaguetteId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as BaguetteId | null;
    if (stored && BAGUETTE_PALETTES.some((p) => p.id === stored)) return stored;
  } catch {
    /* stockage indisponible */
  }
  return DEFAULT_ID;
}

export function persistThemeId(id: BaguetteId) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* stockage indisponible */
  }
}

export const ThemeContext = createContext<BaguetteId>(DEFAULT_ID);

export const useBaguetteTheme = () => useContext(ThemeContext);

export function BaguetteProvider({ id, children }: { id: BaguetteId; children: ReactNode }) {
  const muiTheme = useMemo(() => buildMuiTheme(id), [id]);

  useEffect(() => {
    applyThemeVars(id);
  }, [id]);

  return (
    <ThemeContext.Provider value={id}>
      <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>
    </ThemeContext.Provider>
  );
}
