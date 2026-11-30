"""Logique du bot francetravail.fr (version serveur : pas d'input(), modes dry-run / auto)."""
import re
from urllib.parse import urlencode, urljoin, urlparse

BASE = "https://candidat.francetravail.fr"
SEARCH = f"{BASE}/offres/recherche"

FORMATION_RE = re.compile(
    r"apprentissage|professionnalisation|alternance|"
    r"formation[^\n]{0,200}\n?[^\n]{0,120}exig[ée]e?",
    re.I,
)
SALAIRE_RE = re.compile(r"(Horaire|Mensuel|Annuel)\s+de\s+([^\n]+)", re.I)
NUM_RE = re.compile(r"(\d+(?:[.,]\d+)?)")
MOIS_RE = re.compile(r"sur\s+(\d+(?:[.,]\d+)?)\s+mois", re.I)
HEURES_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*H(?:\s*\d+)?\s*(?:/\s*semaine|hebdo|Horaires)", re.I)
SUBMIT_RE = re.compile(r"^\s*(envoyer|valider|confirmer|postuler)(\s+ma\s+candidature)?\s*$", re.I)
POSTULER_RE = re.compile(r"^\s*postuler", re.I)
SENT_RE = re.compile(r"candidature (a bien été|a été) (envoyée|transmise)|déjà postulé", re.I)


def _f(s):
    return float(s.replace(",", "."))


def salaire_horaire(texte):
    m = SALAIRE_RE.search(texte)
    if not m:
        return None
    kind, reste = m.group(1).lower(), m.group(2)
    m_mois = MOIS_RE.search(reste)
    mois = _f(m_mois.group(1)) if m_mois else 12.0
    nombres = [_f(n) for n in NUM_RE.findall(MOIS_RE.sub("", reste))]
    if not nombres:
        return None
    v = min(nombres)
    m_h = HEURES_RE.search(texte)
    h = _f(m_h.group(1)) if m_h else 35.0
    h = h if 0 < h <= 60 else 35.0
    if kind == "horaire":
        return v
    if kind == "mensuel":
        return v * mois / (h * 52)
    return v / (h * 52)


def accept_cookies(page):
    for txt in ("Tout accepter", "Accepter", "J'accepte"):
        btn = page.get_by_role("button", name=re.compile(txt, re.I))
        if btn.count():
            try:
                btn.first.click(timeout=2000)
                return
            except Exception:
                pass


def collect(vm, q, lieu, max_offres):
    page = vm.page
    params = {"motsCles": q}
    if lieu:
        params["lieux"] = lieu
    page.goto(f"{SEARCH}?{urlencode(params)}", wait_until="domcontentloaded")
    vm.wait(1000)
    accept_cookies(page)
    liens = []
    for _ in range(30):
        if vm.bot_stop.is_set():
            break
        hrefs = page.eval_on_selector_all(
            "a[href*='/offres/recherche/detail/']", "els => els.map(e => e.getAttribute('href'))"
        )
        for h in hrefs:
            url = urljoin(BASE, h.split("?")[0])
            if url not in liens:
                liens.append(url)
        if len(liens) >= max_offres:
            break
        plus = page.locator("a, button").filter(has_text=re.compile(r"offres suivantes", re.I))
        if not plus.count():
            break
        try:
            plus.first.click(timeout=5000)
            vm.wait(1500)
        except Exception:
            break
    return liens[:max_offres]


def traiter(vm, url, smic, mode):
    page, ctx = vm.page, vm.ctx
    page.goto(url, wait_until="domcontentloaded")
    vm.wait(800)
    texte = page.inner_text("main") if page.locator("main").count() else page.inner_text("body")
    titre = (page.locator("h1").first.inner_text() if page.locator("h1").count() else url).strip()

    if FORMATION_RE.search(texte):
        return titre, "exclue (formation / alternance)"
    horaire = salaire_horaire(texte)
    if horaire is not None and horaire < smic - 0.01:
        return titre, f"exclue (sous le SMIC : {horaire:.2f} €/h)"

    btn = page.locator("a, button").filter(has_text=POSTULER_RE)
    if not btn.count():
        return titre, "ignorée (pas de bouton Postuler)"
    btn = btn.first
    href = btn.get_attribute("href") or ""
    if href.startswith("http") and "francetravail.fr" not in urlparse(href).netloc:
        return titre, f"externe → {href}"

    if mode == "dry-run":
        btn.evaluate("el => el.style.outline = '3px solid red'")
        btn.scroll_into_view_if_needed()
        vm.wait(600)
        return titre, "éligible (dry-run, rien envoyé)"

    nb = len(ctx.pages)
    btn.click()
    vm.wait(2000)
    if len(ctx.pages) > nb:
        ext = ctx.pages[-1]
        lien = ext.url
        ext.close()
        return titre, f"externe → {lien}"

    for _ in range(4):
        submit = page.locator("button, input[type=submit]").filter(has_text=SUBMIT_RE)
        if not submit.count():
            break
        try:
            submit.last.click(timeout=5000)
            vm.wait(2000)
        except Exception:
            break

    if SENT_RE.search(page.inner_text("body")):
        return titre, "✅ candidature envoyée"
    return titre, "⚠️ envoi non confirmé"
