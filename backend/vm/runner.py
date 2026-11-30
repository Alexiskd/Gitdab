"""
Machine Ubuntu : un Chromium headless piloté dans un seul thread (Playwright n'est pas thread-safe).
Les requêtes HTTP déposent des commandes dans une file ; le thread les exécute, capture l'écran
en continu et fait tourner le bot France Travail.
"""
import os
import queue
import random
import threading
import time
from datetime import datetime
from pathlib import Path

from . import ftbot

VIEWPORT = {"width": 900, "height": 1200}
PROFILE = Path("/tmp/ft_profile")
BUREAU = Path(os.environ.get("VM_BUREAU", Path.home() / "Bureau"))
EXTENSIONS = {".pdf", ".doc", ".docx", ".odt"}


def bureau():
    BUREAU.mkdir(parents=True, exist_ok=True)
    return sorted(
        ({"nom": f.name, "taille": f.stat().st_size} for f in BUREAU.iterdir() if f.is_file()),
        key=lambda x: x["nom"],
    )


class Machine:
    def __init__(self):
        self.lock = threading.Lock()
        self.cmds = queue.Queue()
        self.thread = None
        self.running = False
        self.screen = b""
        self.url = ""
        self.logs = []
        self.bot_state = "arrêté"
        self.bot_stop = threading.Event()
        self.done = set()
        self.page = self.ctx = None
        self._last_shot = 0.0

    # ---------------------------------------------------------- API (threads HTTP)
    def start(self):
        with self.lock:
            if self.thread and self.thread.is_alive():
                return
            self.running = True
            self.thread = threading.Thread(target=self._loop, daemon=True)
            self.thread.start()

    def stop(self):
        self.bot_stop.set()
        self.running = False

    def send(self, cmd, **kw):
        if not (self.thread and self.thread.is_alive()):
            raise RuntimeError("La machine est éteinte.")
        self.cmds.put((cmd, kw))

    def status(self):
        with self.lock:
            return {
                "running": bool(self.thread and self.thread.is_alive()),
                "url": self.url,
                "bot": self.bot_state,
                "logs": self.logs[-80:],
                "viewport": VIEWPORT,
            }

    def log(self, msg):
        with self.lock:
            self.logs.append(f"{datetime.now():%H:%M:%S}  {msg}")
            self.logs = self.logs[-300:]

    # ---------------------------------------------------------- thread machine
    def wait(self, ms):
        """Attente qui continue de capturer l'écran (utilisée par le bot)."""
        end = time.time() + ms / 1000
        while time.time() < end and not self.bot_stop.is_set():
            self._shot()
            time.sleep(0.15)

    def _shot(self, force=False):
        if not self.page or (not force and time.time() - self._last_shot < 0.6):
            return
        try:
            self.screen = self.page.screenshot(type="jpeg", quality=55)
            self.url = self.page.url
        except Exception:
            pass
        self._last_shot = time.time()

    def _loop(self):
        from playwright.sync_api import sync_playwright

        self.log("Démarrage de Chromium (Ubuntu)…")
        try:
            with sync_playwright() as p:
                self.ctx = p.chromium.launch_persistent_context(
                    str(PROFILE),
                    headless=True,
                    viewport=VIEWPORT,
                    locale="fr-FR",
                    timezone_id="Europe/Paris",
                    args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
                )
                self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()
                self.page.goto(ftbot.LOGIN, wait_until="domcontentloaded")
                ftbot.accept_cookies(self.page)
                self.log("Machine prête : page de connexion France Travail ouverte. Connecte-toi sur l'écran.")
                cvs = [f["nom"] for f in bureau() if Path(f["nom"]).suffix.lower() in EXTENSIONS]
                self.log("Bureau : " + (", ".join(cvs) if cvs else "aucun CV"))
                while self.running:
                    try:
                        cmd, kw = self.cmds.get(timeout=0.3)
                    except queue.Empty:
                        cmd = None
                    if cmd:
                        self._exec(cmd, kw)
                    # suit le dernier onglet ouvert
                    if self.ctx.pages and self.page != self.ctx.pages[-1]:
                        self.page = self.ctx.pages[-1]
                    self._shot()
                self.ctx.close()
        except Exception as e:
            self.log(f"❌ Machine arrêtée : {e}")
        finally:
            self.page = self.ctx = None
            self.screen = b""
            self.bot_state = "arrêté"
            self.log("Machine éteinte.")

    def _exec(self, cmd, kw):
        pg = self.page
        try:
            if cmd == "goto":
                url = kw["url"] if kw["url"].startswith("http") else "https://" + kw["url"]
                pg.goto(url, wait_until="domcontentloaded")
            elif cmd == "click":
                pg.mouse.click(kw["x"] * VIEWPORT["width"], kw["y"] * VIEWPORT["height"])
            elif cmd == "type":
                pg.keyboard.type(kw["text"], delay=30)
            elif cmd == "key":
                pg.keyboard.press(kw["key"])
            elif cmd == "scroll":
                pg.mouse.wheel(0, kw["dy"])
            elif cmd == "back":
                pg.go_back()
            elif cmd == "reload":
                pg.reload()
            elif cmd == "bot":
                self._run_bot(**kw)
            self._shot(force=True)
        except Exception as e:
            self.log(f"⚠️ {cmd} : {e.__class__.__name__}")

    def _run_bot(self, q, lieu, max_offres, smic, mode, cv=""):
        self.bot_stop.clear()
        cv_path = BUREAU / cv if cv else None
        if cv_path and not cv_path.is_file():
            self.log(f"⚠️ CV introuvable sur le Bureau : {cv}")
            cv_path = None
        self.log("CV joint : " + (cv_path.name if cv_path else "aucun (CV de l'espace France Travail)"))
        self.bot_state = f"en cours ({mode})"
        self.log(f"Bot lancé : « {q} » {lieu or 'France'}, max {max_offres}, mode {mode}")
        bilan = {}
        try:
            offres = [u for u in ftbot.collect(self, q, lieu, max_offres) if u not in self.done]
            self.log(f"{len(offres)} offre(s) à traiter")
            for i, url in enumerate(offres, 1):
                if self.bot_stop.is_set():
                    self.log("Bot arrêté.")
                    break
                try:
                    titre, statut = ftbot.traiter(self, url, smic, mode, cv_path)
                except Exception as e:
                    titre, statut = url, f"erreur ({e.__class__.__name__})"
                self.log(f"[{i}/{len(offres)}] {titre[:60]} — {statut}")
                cle = statut.split(" ")[0]
                bilan[cle] = bilan.get(cle, 0) + 1
                if statut.startswith("✅"):
                    self.done.add(url)
                self.wait(int((3 + random.uniform(0, 3)) * 1000))
        finally:
            self.log("Bilan : " + (", ".join(f"{k} {v}" for k, v in bilan.items()) or "rien"))
            self.bot_state = "arrêté"


machine = Machine()
