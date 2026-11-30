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
