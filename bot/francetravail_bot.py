"""
Bot DOM francetravail.fr — postule aux offres directement dans le HTML du site.

Filtres (lus dans la page de chaque offre) :
  - exclut les offres avec formation : alternance, apprentissage, contrat pro, formation « exigée » ;
  - exclut les offres payées sous le SMIC (12,31 €/h brut, réglable avec --smic) ;
  - ignore les offres où « Postuler » renvoie vers un site externe (il faut y aller à la main).

Installation :
    pip install playwright
    playwright install chrome

Usage :
    python francetravail_bot.py --q "serveur" --lieu 78D            # demande « Entrée » avant chaque envoi
    python francetravail_bot.py --q "développeur" --lieu 75D --auto # envoie sans confirmation
    python francetravail_bot.py --q "serveur" --dry-run             # analyse seulement, n'envoie rien

--lieu : code France Travail (75D = Paris, 78D = Yvelines, 95D = Val-d'Oise…), vide = toute la France.
Au 1er lancement, connecte-toi à ton espace candidat dans la fenêtre : la session est gardée
dans ./ft_profile. Les offres déjà traitées sont notées dans ./deja_postule.txt.
"""
import argparse
import random
import re
import time
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse

from playwright.sync_api import TimeoutError as PWTimeout
from playwright.sync_api import sync_playwright

BASE = "https://candidat.francetravail.fr"
SEARCH = f"{BASE}/offres/recherche"
HERE = Path(__file__).resolve().parent
PROFILE = HERE / "ft_profile"
DONE_FILE = HERE / "deja_postule.txt"

FORMATION_RE = re.compile(
    r"apprentissage|professionnalisation|alternance|"
    r"formation[^\n]{0,200}\n?[^\n]{0,120}exig[ée]e?",
    re.I,
)
SALAIRE_RE = re.compile(r"(Horaire|Mensuel|Annuel)\s+de\s+([^\n]+)", re.I)
NUM_RE = re.compile(r"(\d+(?:[.,]\d+)?)")
MOIS_RE = re.compile(r"sur\s+(\d+(?:[.,]\d+)?)\s+mois", re.I)
HEURES_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*H(?:\s*\d+)?\s*(?:/\s*semaine|hebdo|Horaires)", re.I)

# Boutons d'envoi final dans le formulaire de candidature France Travail
SUBMIT_RE = re.compile(r"^\s*(envoyer|valider|confirmer|postuler)(\s+ma\s+candidature)?\s*$", re.I)


def f(s):
    return float(s.replace(",", "."))


def salaire_horaire(texte):
    """Salaire horaire brut minimum lu dans la page, ou None si non indiqué."""
    m = SALAIRE_RE.search(texte)
    if not m:
        return None
    kind, reste = m.group(1).lower(), m.group(2)
    m_mois = MOIS_RE.search(reste)
    mois = f(m_mois.group(1)) if m_mois else 12.0
    nombres = [f(n) for n in NUM_RE.findall(MOIS_RE.sub("", reste))]
    if not nombres:
        return None
    v = min(nombres)
    m_h = HEURES_RE.search(texte)
    h = f(m_h.group(1)) if m_h else 35.0
    h = h if 0 < h <= 60 else 35.0
    if kind == "horaire":
        return v
    if kind == "mensuel":
        return v * mois / (h * 52)
    return v / (h * 52)


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def collect_offres(page, q, lieu, max_offres):
    params = {"motsCles": q}
    if lieu:
        params["lieux"] = lieu
    page.goto(f"{SEARCH}?{urlencode(params)}", wait_until="domcontentloaded")
    _accept_cookies(page)
    liens = []
    for _ in range(30):
        hrefs = page.eval_on_selector_all(
            "a[href*='/offres/recherche/detail/']", "els => els.map(e => e.getAttribute('href'))"
        )
        for h in hrefs:
            url = urljoin(BASE, h.split("?")[0])
            if url not in liens:
                liens.append(url)
        if len(liens) >= max_offres:
            break
        plus = page.locator("a, button").filter(has_text=re.compile(r"afficher les \d+ offres suivantes|offres suivantes", re.I))
        if not plus.count():
            break
        try:
            plus.first.click(timeout=5000)
            page.wait_for_timeout(1500)
        except PWTimeout:
            break
    return liens[:max_offres]


def _accept_cookies(page):
    for txt in ("Tout accepter", "Accepter", "J'accepte"):
        btn = page.get_by_role("button", name=re.compile(txt, re.I))
        if btn.count():
            try:
                btn.first.click(timeout=2000)
                return
            except PWTimeout:
                pass


def postuler(page, ctx, url, smic, mode):
    """Retourne un statut texte pour l'offre."""
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_timeout(800)
    texte = page.inner_text("main") if page.locator("main").count() else page.inner_text("body")
    titre = (page.locator("h1").first.inner_text() if page.locator("h1").count() else url).strip()

    if FORMATION_RE.search(texte):
        return titre, "exclue (formation / alternance)"
    horaire = salaire_horaire(texte)
    if horaire is not None and horaire < smic - 0.01:
        return titre, f"exclue (sous le SMIC : {horaire:.2f} €/h)"

    btn = page.locator("a, button").filter(has_text=re.compile(r"^\s*postuler", re.I))
    if not btn.count():
        return titre, "ignorée (pas de bouton Postuler)"
    btn = btn.first
    href = btn.get_attribute("href") or ""
    if href.startswith("http") and "francetravail.fr" not in urlparse(href).netloc:
        return titre, f"externe → {href}"

    if mode == "dry-run":
        btn.evaluate("el => el.style.outline = '3px solid red'")
        return titre, "éligible (dry-run, rien envoyé)"

    nb_pages = len(ctx.pages)
    btn.click()
    page.wait_for_timeout(2000)
    if len(ctx.pages) > nb_pages:  # nouvel onglet = site externe
        ext = ctx.pages[-1]
        lien = ext.url
        ext.close()
        return titre, f"externe → {lien}"

    if mode == "confirm":
        input(f"   ➜ Vérifie le formulaire pour « {titre} », puis Entrée pour envoyer (Ctrl+C pour quitter)…")

    # Enchaîne les étapes du formulaire jusqu'à l'envoi
    for _ in range(4):
        submit = page.locator("button, input[type=submit]").filter(has_text=SUBMIT_RE)
        if not submit.count():
            break
        try:
            submit.last.click(timeout=5000)
            page.wait_for_timeout(2000)
        except PWTimeout:
            break

    corps = page.inner_text("body")
    if re.search(r"candidature (a bien été|a été) (envoyée|transmise)|déjà postulé", corps, re.I):
        return titre, "✅ candidature envoyée"
    return titre, "⚠️ envoi non confirmé (vérifie dans ton espace)"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--q", default="", help="mots-clés (ex. serveur)")
    ap.add_argument("--lieu", default="", help="code lieu France Travail (ex. 78D)")
    ap.add_argument("--max", type=int, default=20, help="nombre max d'offres analysées")
    ap.add_argument("--smic", type=float, default=12.31, help="SMIC horaire brut")
    ap.add_argument("--delay", type=float, default=4.0, help="pause entre offres (s)")
    ap.add_argument("--auto", action="store_true", help="envoie sans confirmation")
    ap.add_argument("--dry-run", action="store_true", help="analyse sans postuler")
    a = ap.parse_args()
    mode = "dry-run" if a.dry_run else ("auto" if a.auto else "confirm")

    deja = set(DONE_FILE.read_text().split()) if DONE_FILE.exists() else set()

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(PROFILE),
            channel="chrome",
            headless=False,
            viewport={"width": 1366, "height": 900},
        )
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(BASE, wait_until="domcontentloaded")
        _accept_cookies(page)
        input("➡️  Connecte-toi à ton espace candidat France Travail, puis Entrée…")

        offres = [u for u in collect_offres(page, a.q, a.lieu, a.max) if u not in deja]
        log(f"{len(offres)} offre(s) à traiter (mode {mode})")

        bilan = {}
        for i, url in enumerate(offres, 1):
            try:
                titre, statut = postuler(page, ctx, url, a.smic, mode)
            except KeyboardInterrupt:
                break
            except Exception as e:
                titre, statut = url, f"erreur ({e.__class__.__name__})"
            log(f"[{i}/{len(offres)}] {titre} — {statut}")
            cle = statut.split(" ")[0]
            bilan[cle] = bilan.get(cle, 0) + 1
            if mode != "dry-run" and statut.startswith("✅"):
                with DONE_FILE.open("a") as fh:
                    fh.write(url + "\n")
            time.sleep(a.delay + random.uniform(0, a.delay))

        log("Bilan : " + ", ".join(f"{k} {v}" for k, v in bilan.items()))
        input("Entrée pour fermer…")
        ctx.close()


if __name__ == "__main__":
    main()
