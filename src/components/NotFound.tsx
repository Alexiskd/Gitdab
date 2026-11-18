import { Link } from "react-router-dom";

export default function NotFound({ message }: { message: string }) {
  return (
    <div className="empty-state">
      <h2>404 — introuvable</h2>
      <p className="muted">{message}</p>
      <p>
        <Link to="/">← Retour à l'accueil</Link>
      </p>
    </div>
  );
}
