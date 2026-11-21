import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import CssBaseline from "@mui/material/CssBaseline";
import Header from "./components/Header";
import ChatPage from "./pages/ChatPage";
import Home from "./pages/Home";
import RepoPage from "./pages/RepoPage";
import { BaguetteProvider, initialThemeId } from "./theme";

const ARROW_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

export default function App() {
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
    <BaguetteProvider id={initialThemeId()}>
      <CssBaseline />
      <BrowserRouter>
        <Header />
        <div className="mx-auto max-w-[1280px] px-6 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/:owner" element={<Home />} />
            <Route path="/:owner/:repo/*" element={<RepoPage />} />
            <Route
              path="*"
              element={
                <div className="py-12 text-center text-muted">
                  <p>Page introuvable.</p>
                  <a href="/" className="text-accent hover:underline">Retour à l'accueil</a>
                </div>
              }
            />
          </Routes>
        </div>
      </BrowserRouter>
    </BaguetteProvider>
  );
}
