# Gitdab — Offres France Travail

App **React + Django** pour chercher les offres d'emploi France Travail, s'y connecter avec son compte France Travail, et enchaîner les candidatures.

- **Recherche** : mot-clé, département, type de contrat (API officielle *Offres d'emploi v2*).
- **Postuler à toutes** : file d'attente des offres éligibles, une par une, en un clic chacune. Sont exclues :
  - les offres avec formation (alternance, apprentissage, contrat pro, formation exigée) ;
  - les offres payées sous le SMIC (12,31 €/h brut depuis le 1er juin 2026, réglable via `SMIC_HORAIRE`).
  Les offres sans salaire indiqué sont gardées.
- **Mes candidatures** : suivi gardé dans le navigateur.
- **Connexion France Travail** (France Travail Connect) ou mode invité.

> Le bouton « Postuler » ouvre le formulaire / le mail de l'employeur : France Travail ne fournit pas d'API pour envoyer une candidature à ta place.

## Prérequis France Travail

1. Crée un compte sur <https://francetravail.io>, puis une application.
2. Abonne-la à l'API **Offres d'emploi v2** → tu obtiens `FT_CLIENT_ID` / `FT_CLIENT_SECRET`.
3. Pour la page de connexion : demande l'accès **France Travail Connect** (accès sur habilitation) et déclare l'URL de retour `https://<ton-app>.onrender.com/api/auth/callback`.

## Lancer en local

```bash
# Backend
cd backend
cp .env.example .env          # remplis FT_CLIENT_ID / FT_CLIENT_SECRET
pip install -r requirements.txt
python manage.py runserver

# Frontend (autre terminal)
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

## Déployer sur Render

Le fichier `render.yaml` crée un service web Docker (`gitdab-offres`) : le Dockerfile compile le React puis lance Django + gunicorn.
Dans Render, renseigne `FT_CLIENT_ID`, `FT_CLIENT_SECRET` et `FT_REDIRECT_URI`.

## Structure

```
backend/   Django : config/ + offres/ (client France Travail, API, connexion)
frontend/  React (Vite) : page de connexion, offres, file « Postuler à toutes », candidatures
Dockerfile, render.yaml
```

## Bot DOM francetravail.fr (local)

Le dossier `bot/` contient un script Playwright qui postule dans le HTML de francetravail.fr, depuis ton Chrome connecté à ton espace candidat. Il applique les mêmes filtres (formation, SMIC) et ignore les offres qui renvoient vers un site externe.

```bash
cd bot
pip install -r requirements.txt
playwright install chrome
python francetravail_bot.py --q "serveur" --lieu 78D --dry-run   # analyse seulement
python francetravail_bot.py --q "serveur" --lieu 78D             # confirme chaque envoi
python francetravail_bot.py --q "serveur" --lieu 78D --auto      # envoie tout seul
```

> Postuler en masse peut entraîner une limitation du compte par France Travail : garde des volumes raisonnables (`--max`, `--delay`).

## Machine Ubuntu (depuis le téléphone)

Onglet **Machine** de l'app : un Chromium headless tourne dans le conteneur Ubuntu 24.04 (image Playwright) sur Render. L'écran est affiché en direct ; on tape dessus pour cliquer, on écrit avec le champ texte. Une fois connecté à son espace candidat France Travail, on lance le bot (mode Test ou Auto) directement depuis le téléphone.

- Protégé par `VM_PASSWORD` (à définir dans Render), car la machine garde ta session France Travail.
- La session est perdue quand Render redémarre ou met le service en veille : il faut alors se reconnecter.
- Au démarrage, la machine ouvre directement la page de connexion France Travail.
- **Bureau** (`/root/Bureau`) : le CV est intégré à l'image Ubuntu pendant la construction. Il est stocké **chiffré** dans `os/Bureau/*.enc` et déchiffré avec la variable Render `CV_KEY`. On peut aussi déposer d'autres CV depuis l'onglet Machine.
- Le bot joint automatiquement le CV choisi quand le formulaire propose un champ fichier.
