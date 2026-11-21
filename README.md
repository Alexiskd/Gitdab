# Gitdab

Un client GitHub open source construit avec React — **et son graphe git 2D** : visualisez branches, commits, fusions et pull requests comme jamais.

## Fonctionnalités

- **Explorer** n'importe quel utilisateur ou organisation publique (`Alexiskd`, `vercel`, …)
- **Code** : arborescence au choix en **3D** ou en **liste 2D plate (comme sur GitHub)** — clic sur un dossier dans le graphe 3D : développement de l'arborescence · navigation de dossiers en dossiers, contenu des fichiers, README
- **Commits** : historique d'une branche, liens vers GitHub
- **Branches** : liste avec tips, branche par défaut et protégée
- **Pull requests & Issues** : état (ouverte/fermée/fusionnée/brouillon), labels, auteurs
- **Graphe 2D** (colonne latérale) : historique de la branche `main` — commits reliés à leurs parents, pull requests fusionnées marquées `#N`, survol pour le détail

## Stack

- [Vite](https://vitejs.dev) + [React 19](https://react.dev) + TypeScript
- [@react-three/fiber](https://docs.pmnd.rs) + [three.js](https://threejs.org) pour la 3D
- API REST GitHub (`2026-03-10`), **sans authentification**

## Lancer en local

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build de production dans dist/
```

## Chat Mistral (`mistral-small-latest`)

Une interface de chat minimale sur [`/chat`](http://localhost:5173/chat) (bouton **Chat IA** dans l'en-tête) appelle l'API Mistral avec le **SDK TypeScript officiel** [`@mistralai/mistralai`](https://github.com/mistralai/client-ts). La clé `MISTRAL_API_KEY` ne quitte **jamais le serveur** : elle est lue uniquement par le plugin Vite `server/mistral-chat.ts`, qui expose `POST /api/chat` en dev comme en preview.

```bash
npm install
cp .env.example .env        # puis renseignez MISTRAL_API_KEY dans .env
npm run dev                 # http://localhost:5173/chat
# ou build de production servi avec le même endpoint :
npm run build && npm run preview   # http://localhost:4173/chat
```

Contrat de l'API interne : `POST /api/chat` avec `{ "messages": [{ "role": "user", "content": "…" }] }` renvoie `{ "reply": "…" }` (modèle `mistral-small-latest`).

## Limites connues

- Sans token, l'API GitHub autorise **60 requêtes/heure** par IP ; un compteur s'affiche dans l'en-tête. Les résultats sont mis en cache 5 minutes.
- Le graphe 2D récupère au maximum 100 commits de la branche par défaut.
- Pour augmenter les limites : brancher un PAT (source de données à modifier dans `src/api/github.ts`).
