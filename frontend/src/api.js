async function get(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}

export const api = {
  me: () => get("/api/auth/me"),
  logout: () => fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }),
  search: ({ q, departement, contrat, page }) =>
    get(`/api/offres/?${new URLSearchParams({ q, departement, contrat, page })}`),
  eligibles: ({ q, departement, contrat }) =>
    get(`/api/offres/eligibles/?${new URLSearchParams({ q, departement, contrat })}`),
  detail: (id) => get(`/api/offres/${encodeURIComponent(id)}/`),
};

// Suivi des candidatures, gardé dans le navigateur
const KEY = "gitdab-candidatures";
export const candidatures = {
  list() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch {
      return [];
    }
  },
  add(offre) {
    const list = candidatures.list().filter((c) => c.id !== offre.id);
    list.unshift({
      id: offre.id,
      intitule: offre.intitule,
      entreprise: offre.entreprise,
      lieu: offre.lieu,
      url: offre.url_postuler || offre.url_ft,
      date: new Date().toISOString(),
    });
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {}
    return list;
  },
  remove(id) {
    const list = candidatures.list().filter((c) => c.id !== id);
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {}
    return list;
  },
};
