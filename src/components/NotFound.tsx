import { Link } from "react-router-dom";

export default function NotFound({ message }: { message: string }) {
  return (
    <div className="text-center text-muted py-12">
      <h2 className="text-lg font-semibold text-fg">404 — introuvable</h2>
      <p className="text-muted">{message}</p>
      <p className="mt-3">
        <Link to="/" className="text-accent hover:underline">← Retour à l'accueil</Link>
      </p>
    </div>
  );
}
