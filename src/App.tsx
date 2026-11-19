import { useEffect, useMemo, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Header from "./components/Header";
import Home from "./pages/Home";
import RepoPage from "./pages/RepoPage";
import {
  ThemeContext,
  applyThemeVars,
  buildMuiTheme,
  initialThemeId,
  persistThemeId,
} from "./theme";
import type { ThemeId } from "./theme";

const ARROW_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);
  const muiTheme = useMemo(() => buildMuiTheme(themeId), [themeId]);

  useEffect(() => {
    applyThemeVars(themeId);
  }, [themeId]);

  const changeTheme = (id: ThemeId) => {
    setThemeId(id);
    persistThemeId(id);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ARROW_KEYS.has(e.key)) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))
      )
        return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <ThemeContext.Provider value={themeId}>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        <BrowserRouter>
          <Header themeId={themeId} onThemeChange={changeTheme} />
          <div className="page">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/:owner" element={<Home />} />
              <Route path="/:owner/:repo/*" element={<RepoPage />} />
              <Route
                path="*"
                element={
                  <div className="empty-state">
                    <p>Page introuvable.</p>
                    <a href="/">Retour à l'accueil</a>
                  </div>
                }
              />
            </Routes>
          </div>
        </BrowserRouter>
      </ThemeProvider>
    </ThemeContext.Provider>
  );
}
