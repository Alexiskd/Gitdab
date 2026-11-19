import { Link } from "react-router-dom";
import type { ContentEntry } from "../../api/github";

const ICONS: Record<ContentEntry["type"], string> = {
  dir: "▸",
  file: "◇",
  symlink: "↗",
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function FileTreeFlat({ entries, path, navPath }: {
  entries: ContentEntry[];
  path: string;
  navPath: (p: string) => string;
}) {
  const sorted = [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name, "fr", { numeric: true });
  });

  const parentPath = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";

  return (
    <div className="file-table">
      {path !== "" && (
        <Link className="file-row muted" to={navPath(parentPath)}>
          <span className="file-icon">…</span>
          <span>..</span>
        </Link>
      )}
      {sorted.length === 0 && (
        <div className="file-row muted">Ce dossier est vide</div>
      )}
      {sorted.map((e) => (
        <Link key={e.path} className="file-row" to={navPath(e.path)}>
          <span className={`file-icon ${e.type}`}>{ICONS[e.type]}</span>
          <span style={{ fontWeight: e.type === "dir" ? 600 : 400 }}>{e.name}</span>
          {e.type !== "dir" && <span className="size">{formatSize(e.size)}</span>}
        </Link>
      ))}
    </div>
  );
}
