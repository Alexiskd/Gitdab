import { aiComplete, getAiKey, getAiProvider } from "./ai";
import { gh, ghBytes } from "./github";

export type ConnKind = "frontend" | "backend" | "internal" | "external";

export interface ConnNode {
  id: string;
  label: string;
  kind: ConnKind;
  detail?: string;
}

export interface ConnEdge {
  from: string;
  to: string;
}

export interface ConnAnalysis {
  projectType: string;
  language: string;
  frameworks: string[];
  nodes: ConnNode[];
  edges: ConnEdge[];
  usedAi: boolean;
  generatedCode?: string;
  warning?: string;
}

interface TreeEntry {
  path: string;
  type: string;
  size?: number;
}

interface PkgJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const MAX_FILES = 12;
const MAX_FILE_BYTES = 150_000;

const SRC_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|py|go|rb|php|java|kt|cs|swift)$/i;
const CONFIGISH = /^(package\.json|requirements\.txt|go\.mod|Cargo\.toml|pom\.xml|composer\.json|pubspec\.yaml|pyproject\.toml)$/i;
const SKIP_PATH = /(node_modules|dist|build|\.min\.|\.d\.ts$|test|spec|vendor|mocks)/i;

const FRONTEND_MARKERS: Record<string, string> = {
  react: "React",
  "react-native": "React Native",
  "@angular/core": "Angular",
  vue: "Vue",
  svelte: "Svelte",
  next: "Next.js",
  nuxt: "Nuxt",
  "@ionic/react": "Ionic",
};
const BACKEND_MARKERS: Record<string, string> = {
  "@nestjs/core": "NestJS",
  express: "Express",
  fastify: "Fastify",
  hapi: "Hapi",
  koa: "Koa",
  "django-countries": "Django",
  "@types/express": "Express",
};

const REQUIREMENTS_MARKERS: Record<string, string> = {
  django: "Django",
  flask: "Flask",
  fastapi: "FastAPI",
  uvicorn: "FastAPI",
  falcon: "Falcon",
  aiohttp: "aiohttp",
};

const GO_MARKERS: Record<string, string> = {
  "github.com/gin-gonic/gin": "Gin",
  "github.com/labstack/echo": "Echo",
  "github.com/gofiber/fiber": "Fiber",
  "github.com/go-chi/chi": "Chi",
  "github.com/gorilla/mux": "Gorilla",
};

function extractStringLiterals(code: string): string[] {
  const out: string[] = [];
  const re = /(["'`])((?:\\.|(?!\1)[\s\S])*)\1/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const raw = m[2].trim();
    if (raw) out.push(raw);
    if (out.length > 2_000) break;
  }
  return out;
}

function isInternalRoute(s: string): boolean {
  if (!s.startsWith("/")) return false;
  if (/^\/(api|v\d+|graphql|rpc|rest|gql)/i.test(s)) return true;
  return /^\/[\w./-]{2,}$/i.test(s) && /api|query|user|auth|login|data|service/i.test(s);
}

export function domainOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname.endsWith(".local")) return null;
    return u.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function analyzeFiles(files: Map<string, string>, hasFrontend: boolean, hasBackend: boolean): {
  nodes: ConnNode[];
  edges: ConnEdge[];
} {
  const domainMap = new Map<string, ConnNode>();
  const routeMap = new Map<string, ConnNode>();
  let sourceId = "app";

  if (hasFrontend) sourceId = "frontend";
  else if (hasBackend) sourceId = "backend";

  for (const [path, code] of files) {
    for (const lit of extractStringLiterals(code)) {
      if (/^https?:\/\//i.test(lit)) {
        const domain = domainOf(lit);
        if (!domain) continue;
        const id = `ext:${domain}`;
        if (!domainMap.has(id)) {
          domainMap.set(id, { id, label: domain, kind: "external", detail: path });
        }
      } else if (isInternalRoute(lit)) {
        const id = `int:${lit}`;
        if (!routeMap.has(id)) {
          routeMap.set(id, { id, label: lit, kind: "internal", detail: path });
        }
      }
    }
  }

  const nodes: ConnNode[] = [];
  const edges: ConnEdge[] = [];

  const push = (n: ConnNode) => {
    nodes.push(n);
  };

  if (hasFrontend) push({ id: "frontend", label: "Frontend", kind: "frontend" });
  if (hasBackend) push({ id: "backend", label: "Backend", kind: "backend" });
  if (nodes.length === 0) push({ id: "app", label: "Application", kind: "internal" });

  // un backend identifié appelle les routes internes ; sinon la source dominante
  const internalSource = hasBackend && hasFrontend ? "backend" : sourceId;

  for (const r of routeMap.values()) {
    push(r);
    edges.push({ from: internalSource, to: r.id });
    if (hasFrontend && hasBackend) edges.push({ from: "frontend", to: "backend" });
  }
  for (const d of domainMap.values()) {
    push(d);
    for (const mod of nodes.filter((n) => n.kind === "frontend" || n.kind === "backend")) {
      edges.push({ from: mod.id, to: d.id });
    }
    if (nodes.every((n) => n.kind === "internal" || n.kind === "external")) {
      edges.push({ from: "app", to: d.id });
    }
  }

  return { nodes, edges };
}

function detectFrameworks(pkg: PkgJson | null, requirements: string | null, goMod: string | null): {
  frameworks: string[];
  hasFrontend: boolean;
  hasBackend: boolean;
} {
  const frameworks: string[] = [];
  let hasFrontend = false;
  let hasBackend = false;
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };

  for (const [dep, label] of Object.entries(FRONTEND_MARKERS)) {
    if (dep in deps) {
      frameworks.push(label);
      hasFrontend = true;
    }
  }
  for (const [dep, label] of Object.entries(BACKEND_MARKERS)) {
    if (dep in deps) {
      frameworks.push(label);
      hasBackend = true;
    }
  }
  if (requirements) {
    for (const [needle, label] of Object.entries(REQUIREMENTS_MARKERS)) {
      if (new RegExp(`(^|\\s|>=|~|=)${needle}`, "i").test(requirements)) {
        frameworks.push(label);
        hasBackend = true;
      }
    }
  }
  if (goMod) {
    for (const [needle, label] of Object.entries(GO_MARKERS)) {
      if (goMod.includes(needle)) {
        frameworks.push(label);
        hasBackend = true;
      }
    }
  }

  return { frameworks: [...new Set(frameworks)], hasFrontend, hasBackend };
}

function scanCodeMarkers(files: Map<string, string>, fallbackLanguage: string): {
  frameworks: string[];
  hasFrontend: boolean;
  hasBackend: boolean;
} {
  const frameworks: string[] = [];
  let hasFrontend = false;
  let hasBackend = false;
  for (const [path, code] of files) {
    if (/@nestjs\/(core|common)/.test(code)) {
      frameworks.push("NestJS");
      hasBackend = true;
    }
    if (/from ['"]express['"]/.test(code)) {
      frameworks.push("Express");
      hasBackend = true;
    }
    if (/from ['"]fastify/.test(code)) {
      frameworks.push("Fastify");
      hasBackend = true;
    }
    if (/from ['"]fastapi/.test(code)) {
      frameworks.push("FastAPI");
      hasBackend = true;
    }
    if (/from ['"]django|django\.conf/.test(code)) {
      frameworks.push("Django");
      hasBackend = true;
    }
    if (/from ['"]flask/.test(code)) {
      frameworks.push("Flask");
      hasBackend = true;
    }
    if (/(\.tsx|\.jsx|\.vue|\.svelte)$/.test(path)) hasFrontend = true;
    if (hasFrontend && !frameworks.length && fallbackLanguage) {
      frameworks.push("app à composants (" + fallbackLanguage + ")");
    }
  }
  return { frameworks: [...new Set(frameworks)], hasFrontend, hasBackend };
}

const LANGUAGE_BY_EXT: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  vue: "Vue",
  svelte: "Svelte",
  py: "Python",
  go: "Go",
  rb: "Ruby",
  php: "PHP",
  java: "Java",
  kt: "Kotlin",
  cs: "C#",
  swift: "Swift",
};

export async function analyzeConnections(
  owner: string,
  repo: string,
  branch: string,
  useAi: boolean
): Promise<ConnAnalysis> {
  const tree = await gh<{ tree: TreeEntry[] }>(
    `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch || "HEAD")}?recursive=1`
  );
  const blobs = tree.tree.filter(
    (e) =>
      e.type === "blob" &&
      (SRC_EXT.test(e.path) || CONFIGISH.test(e.path.split("/").pop() ?? "")) &&
      !SKIP_PATH.test(e.path) &&
      (e.size ?? 0) <= MAX_FILE_BYTES
  );

  const scored = blobs
    .map((e) => {
      const base = e.path.split("/").pop() ?? "";
      let score = 0;
      if (CONFIGISH.test(base)) score += 12;
      if (/^(src|app|lib|server|services|api)\//.test(e.path)) score += 4;
      if (/package\.json/.test(base)) score += 2;
      if (/(client|service|route|controller|api|http)/i.test(e.path)) score += 3;
      if (SRC_EXT.test(base)) score += 1;
      return { entry: e, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_FILES);

  const files = new Map<string, string>();
  const extCount = new Map<string, number>();
  for (const e of tree.tree.filter((x) => x.type === "blob" && SRC_EXT.test(x.path))) {
    const ext = (e.path.split(".").pop() ?? "").toLowerCase();
    if (LANGUAGE_BY_EXT[ext]) extCount.set(LANGUAGE_BY_EXT[ext], (extCount.get(LANGUAGE_BY_EXT[ext]) ?? 0) + 1);
  }

  let pkg: PkgJson | null = null;
  let requirements: string | null = null;
  let goMod: string | null = null;

  for (const { entry } of scored) {
    try {
      const bytes = await ghBytes(`/repos/${owner}/${repo}/contents/${entry.path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch || "HEAD")}`);
      const text = new TextDecoder().decode(bytes.slice(0, MAX_FILE_BYTES));
      files.set(entry.path, text);
      const base = entry.path.split("/").pop() ?? "";
      if (base === "package.json") {
        try {
          pkg = JSON.parse(text) as PkgJson;
        } catch {
          /* package.json invalide */
        }
      } else if (base === "requirements.txt") requirements = text;
      else if (base === "go.mod") goMod = text;
    } catch {
      /* fichier ignoré (trop gros, renommé, droit) */
    }
  }

  const language =
    [...extCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "inconnu";
  const detected = detectFrameworks(pkg, requirements, goMod);
  const codeScan = scanCodeMarkers(files, language);
  const frameworks = [...new Set([...detected.frameworks, ...codeScan.frameworks])];
  const hasFrontend = detected.hasFrontend || codeScan.hasFrontend;
  const hasBackend = detected.hasBackend || codeScan.hasBackend;

  const { nodes, edges } = analyzeFiles(files, hasFrontend, hasBackend);

  const base: ConnAnalysis = {
    projectType: hasFrontend && hasBackend ? "fullstack" : hasFrontend ? "frontend" : hasBackend ? "backend" : "library",
    language,
    frameworks,
    nodes,
    edges,
    usedAi: false,
  };

  if (!useAi || !getAiKey() || !getAiProvider()) return base;

  try {
    return await aiRefine(owner, repo, base, files, language, frameworks, hasFrontend, hasBackend);
  } catch (e) {
    return {
      ...base,
      usedAi: false,
      warning: `Analyse IA indisponible (repli sur l'analyse locale) : ${e instanceof Error ? e.message : ""}`,
    };
  }
}

const PROMPT_SYSTEM = `Tu es un analyste de code senior. Ton verdict sur un projet doit TOUJOURS être rendu sous la forme d'un programme JavaScript qui construit un graphe de connexions API.`;

function buildGraphPrompt(
  owner: string,
  repo: string,
  language: string,
  frameworks: string[],
  hasFrontend: boolean,
  hasBackend: boolean,
  excerpts: string
): string {
  return `## Contexte
- Dépôt : ${owner}/${repo}
- Langue principale détectée : ${language}
- Frameworks détectés : ${frameworks.join(", ") || "aucun"} (frontend : ${hasFrontend ? "oui" : "non"}, backend : ${hasBackend ? "oui" : "non"})

## Extraits du dépôt (lignes contenant des appels réseau / API)
${excerpts || "(aucun)"}

## Mission
Analyse ce dépôt : type de projet (frontend / backend / fullstack / library), langage réel, frameworks, puis identifie les CONNEXIONS API :
- internes : routes HTTP exposées par l'application elle-même (/api/..., /v1/..., graphql...)
- externes : domaines tiers contactés (api.github.com, fonts.googleapis.com, cdn, SaaS...)
- et QUI appelle QUOI (frontend -> backend -> route -> domaine externe)

## Rendu attendu — VERDICT EN CODE JAVASCRIPT
Ta réponse FINALE doit être UNIQUEMENT un programme JavaScript valide (corps de fonction), sans balises markdown, sans texte avant ou après :
1. Programme PUR : pas d'import, pas de require, pas d'accès au DOM, pas de fetch, pas de réseau, pas de timer, pas de boucle infinie. Déterministe et synchrone.
2. Tes explications d'analyse DEVAVENT être des commentaires \`// verdict : ...\` dans le code — le code est ton verdict.
3. Le programme construit :
   - \`nodes\` : tableau d'objets \`{ id, label, kind, detail }\`
       * kind ∈ "frontend" | "backend" | "internal" | "external"
       * \`internal\` = connexion interne à l'app (route), \`external\` = service/api externe (domaine)
       * id des routes internes : \`int:/api/...\` ; id des services externes : \`ext:domaine.tld\`
       * detail (optionnel) : chemin du fichier d'où vient la connexion
   - \`edges\` : tableau d'objets \`{ from, to }\` dont from/to référencent des id existants de \`nodes\`
   - Maximum 24 nœuds, aucun id dupliqué, minimum 1 nœud composant (frontend, backend ou app)
4. Dernière instruction OBLIGATOIRE du programme :
\`return { projectType, language, frameworks, nodes, edges };\`
   avec projectType ∈ "frontend" | "backend" | "fullstack" | "library", language = string, frameworks = tableau de strings.

Exemple de forme attendue (à ADAPTER au dépôt analysé) :
\`\`\`
// verdict : app React qui appelle la GitHub REST API
const nodes = [{ id: "frontend", label: "Frontend", kind: "frontend" }, { id: "ext:api.github.com", label: "api.github.com", kind: "external", detail: "src/api/github.ts" }];
const edges = [{ from: "frontend", to: "ext:api.github.com" }];
const projectType = "frontend";
const language = ${JSON.stringify(language)};
const frameworks = ${JSON.stringify(frameworks)};
return { projectType, language, frameworks, nodes, edges };
\`\`\``;
}

function stripCodeFence(raw: string): string {
  const t = raw.trim();
  const fenced = t.match(/^```(?:javascript|js)?\s*([\s\S]*?)\s*```$/i);
  return (fenced ? fenced[1] : t).trim();
}

const VALID_KINDS = new Set<string>(["frontend", "backend", "internal", "external"]);
const MAX_AI_NODES = 24;

function evalGeneratedGraph(raw: string, base: ConnAnalysis): { analysis: ConnAnalysis; ok: boolean } {
  const code = stripCodeFence(raw);
  const fallback = (): ConnAnalysis => ({
    ...base,
    generatedCode: code,
    usedAi: false,
    warning: "Code IA invalide — repli sur l'analyse locale.",
  });

  let out: {
    projectType?: unknown;
    language?: unknown;
    frameworks?: unknown;
    nodes?: unknown;
    edges?: unknown;
  };
  try {
    out = new Function(`"use strict";\n${code}`)();
  } catch {
    return { analysis: fallback(), ok: false };
  }
  if (!out || typeof out !== "object") return { analysis: fallback(), ok: false };

  const nodes: ConnNode[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(out.nodes)) {
    for (const n of out.nodes) {
      if (!n || typeof n !== "object") continue;
      const { id, label, kind, detail } = n as Record<string, unknown>;
      if (typeof id !== "string" || !id || typeof label !== "string" || !VALID_KINDS.has(kind as string)) continue;
      if (seenIds.has(id) || nodes.length >= MAX_AI_NODES) continue;
      seenIds.add(id);
      nodes.push({ id, label, kind: kind as ConnKind, detail: typeof detail === "string" ? detail : undefined });
    }
  }
  if (nodes.length === 0) return { analysis: fallback(), ok: false };

  const edges: ConnEdge[] = [];
  const seenEdges = new Set<string>();
  if (Array.isArray(out.edges)) {
    for (const e of out.edges) {
      if (!e || typeof e !== "object") continue;
      const { from, to } = e as Record<string, unknown>;
      if (typeof from !== "string" || typeof to !== "string") continue;
      if (!seenIds.has(from) || !seenIds.has(to) || from === to) continue;
      const key = `${from}->${to}`;
      if (seenEdges.has(key) || edges.length >= MAX_AI_NODES * 3) continue;
      seenEdges.add(key);
      edges.push({ from, to });
    }
  }

  const aiProject =
    typeof out.projectType === "string" && /frontend|backend|fullstack|library/.test(out.projectType)
      ? out.projectType
      : base.projectType;
  const aiLanguage = typeof out.language === "string" && out.language ? out.language : base.language;
  const aiFrameworks = Array.isArray(out.frameworks)
    ? out.frameworks.filter((f): f is string => typeof f === "string" && f.length > 0)
    : [];

  return {
    analysis: {
      projectType: aiProject,
      language: aiLanguage,
      frameworks: [...new Set([...aiFrameworks, ...base.frameworks])],
      nodes,
      edges,
      usedAi: true,
      generatedCode: code,
    },
    ok: true,
  };
}

async function aiRefine(
  owner: string,
  repo: string,
  base: ConnAnalysis,
  files: Map<string, string>,
  language: string,
  frameworks: string[],
  hasFrontend: boolean,
  hasBackend: boolean
): Promise<ConnAnalysis> {
  const excerpts = [...files.entries()]
    .map(([path, code]) => {
      const lines = code
        .split("\n")
        .map((l, i) => ({ l, i }))
        .filter(
          ({ l }) =>
            /https?:\/\//i.test(l) ||
            /fetch\(|axios\.|http\.Get|requests\.\w+\(|request\(|client\./i.test(l)
        )
        .slice(0, 6)
        .map(({ l, i }) => `${i + 1}: ${l.trim().slice(0, 160)}`);
      return lines.length ? `## ${path}\n${lines.join("\n")}` : "";
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 6_000);

  const prompt = buildGraphPrompt(owner, repo, language, frameworks, hasFrontend, hasBackend, excerpts);
  const raw = await aiComplete([
    { role: "system", content: PROMPT_SYSTEM },
    { role: "user", content: prompt },
  ]);

  const { analysis } = evalGeneratedGraph(raw, base);
  return analysis;
}
