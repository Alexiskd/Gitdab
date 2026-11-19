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
    <div className="rounded-lg border border-line overflow-hidden">
      {path !== "" && (
        <Link className="flex items-center gap-2.5 px-4 py-2 text-muted no-underline hover:bg-surface hover:no-underline border-b border-hairline" to={navPath(parentPath)}>
          <span className="text-muted">…</span>
          <span>..</span>
        </Link>
      )}
      {sorted.length === 0 && (
        <div className="flex items-center gap-2.5 px-4 py-2 text-muted">Ce dossier est vide</div>
      )}
      {sorted.map((e) => (
        <Link key={e.path} className="flex items-center gap-2.5 px-4 py-2 text-fg border-b border-hairline last:border-b-0 hover:bg-surface hover:no-underline" to={navPath(e.path)}>
          <span className={e.type === "dir" ? "text-[#54aeff]" : "text-muted"}>{ICONS[e.type]}</span>
          <span className={e.type === "dir" ? "font-semibold" : ""}>{e.name}</span>
          {e.type !== "dir" && <span className="ml-auto text-muted text-xs">{formatSize(e.size)}</span>}
        </Link>
      ))}
    </div>
  );
}
