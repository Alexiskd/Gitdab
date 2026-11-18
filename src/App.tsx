import { Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import Home from "./pages/Home";
import RepoPage from "./pages/RepoPage";

export default function App() {
  return (
    <>
      <Header />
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
    </>
  );
}
