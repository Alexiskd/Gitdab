const API_ROOT = "https://api.github.com";
export const API_VERSION = "2026-03-10";

const TOKEN_KEY = "gitdab_gh_token";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    if (token.trim()) localStorage.setItem(TOKEN_KEY, token.trim());
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* stockage indisponible (navigation privée stricte) */
  }
}

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const cache = new Map<string, unknown>();

let rateRemaining: number | null = null;
let rateLimit = 60;
const listeners = new Set<() => void>();

export function subscribeRateLimit(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getRateLimit() {
  return { remaining: rateRemaining, limit: rateLimit, authenticated: !!getToken() };
}

function updateRate(headers: Headers) {
  const remaining = headers.get("x-ratelimit-remaining");
  const limit = headers.get("x-ratelimit-limit");
  if (remaining !== null) rateRemaining = Number(remaining);
  if (limit !== null) rateLimit = Number(limit);
  listeners.forEach((fn) => fn());
}

export async function ghBytes(path: string): Promise<Uint8Array> {
  const url = path.startsWith("http") ? path : `${API_ROOT}${path}`;
  const token = getToken();
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github.raw",
      "X-GitHub-Api-Version": API_VERSION,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  updateRate(res.headers);

  if (res.status === 401) {
    throw new GitHubError(
      401,
      "Token GitHub invalide ou expiré — retirez-le et régénérez-en un nouveau."
    );
  }
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
    throw new GitHubError(
      403,
      "Limite de l'API atteinte (60 requêtes/heure sans token). Enregistrez un token GitHub dans l'en-tête pour passer à 5 000/h."
    );
  }
  if (!res.ok) {
    throw new GitHubError(res.status, `Erreur GitHub ${res.status} : ${res.statusText || "téléchargement impossible"}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export type CacheEntry = { cachedAt: number };
export const cacheMeta = new Map<string, CacheEntry>();

export async function gh<T>(path: string, ttlMs = 5 * 60_000): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_ROOT}${path}`;
  const hit = cache.get(url);
  if (hit !== undefined) return hit as T;

  const token = getToken();
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  updateRate(res.headers);

  if (res.status === 401) {
    throw new GitHubError(
      401,
      "Token GitHub invalide ou expiré — retirez-le et régenérez-en un nouveau."
    );
  }
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
    throw new GitHubError(
      403,
      "Limite de l'API atteinte (60 requêtes/heure sans token). Enregistrez un token GitHub dans l'en-tête pour passer à 5 000/h."
    );
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      if (typeof body?.message === "string") message = body.message;
    } catch {
      /* keep statusText */
    }
    throw new GitHubError(res.status, message);
  }

  const data = (await res.json()) as T;
  cache.set(url, data);
  cacheMeta.set(url, { cachedAt: Date.now() });
  setTimeout(() => {
    cache.delete(url);
    cacheMeta.delete(url);
    listeners.forEach((fn) => fn());
  }, ttlMs);
  return data;
}

export interface User {
  login: string;
  avatar_url: string;
  type: string;
  public_repos: number;
  bio: string | null;
  html_url: string;
}

export interface Repo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string; avatar_url: string };
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  default_branch: string;
  html_url: string;
  updated_at: string;
  fork: boolean;
  topics?: string[];
  size: number;
}

export interface CommitItem {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name: string; email: string; date: string } | null;
    committer: { name: string; date: string } | null;
  };
  author: { login: string; avatar_url: string } | null;
  parents: { sha: string; html_url: string }[];
}

export interface Branch {
  name: string;
  commit: { sha: string };
  protected: boolean;
}

export interface PullRequest {
  id: number;
  number: number;
  title: string;
  state: string;
  draft: boolean;
  user: { login: string; avatar_url: string } | null;
  head: { ref: string; sha: string; label: string };
  base: { ref: string; sha: string; label: string };
  html_url: string;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
}

export interface Issue {
  id: number;
  number: number;
  title: string;
  state: string;
  user: { login: string; avatar_url: string } | null;
  html_url: string;
  created_at: string;
  pull_request?: unknown;
  labels: { name: string; color: string }[];
}

export const BINARY_EXT = /\.(png|jpe?g|gif|webp|svg|ico|zip|tar|gz|tgz|7z|rar|pdf|woff2?|ttf|eot|mp4|mp3|wav|ogg|mov|avi|bin|exe|dll|so|dylib|class|jar|wasm)$/i;

export function decodeBase64(b64: string): string {
  const bin = atob(b64.replace(/\n/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodePathSegments(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export interface ContentEntry {
  name: string;
  path: string;
  type: "file" | "dir" | "symlink";
  size: number;
  sha: string;
  download_url: string | null;
  html_url: string;
  content?: string;
}

export type CommitListResponse = CommitItem[];
export type BranchListResponse = Branch[];
export type PullListResponse = PullRequest[];
export type PullItem = PullRequest;
export type IssueListResponse = Issue[];
export type IssueItem = Issue;

export function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  const m = Math.floor(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `il y a ${d} j`;
  return new Date(iso).toLocaleDateString("fr-FR");
}
