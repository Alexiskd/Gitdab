# Gitdab

Un client GitHub open source construit avec React — **et son graphe git 3D** : visualisez branches, commits, fusions et pull requests comme jamais.

## Fonctionnalités

- **Explorer** n'importe quel utilisateur ou organisation publique (`Alexiskd`, `vercel`, …)
- **Code** : arborescence au choix en **3D** ou en **liste 2D plate (comme sur GitHub)** — clic sur un dossier dans le graphe 3D : développement de l'arborescence · navigation de dossiers en dossiers, contenu des fichiers, README
- **Commits** : historique d'une branche, liens vers GitHub
- **Branches** : liste avec tips, branche par défaut et protégée
- **Pull requests & Issues** : état (ouverte/fermée/fusionnée/brouillon), labels, auteurs
- **Graphe 3D** : commits en sphères positionnées par branche (lanes) et temps, arêtes parent→enfant, PRs ouvertes reliées tête→base, étiquettes de branches, caméra orbite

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

## Limites connues

- Sans token, l'API GitHub autorise **60 requêtes/heure** par IP ; un compteur s'affiche dans l'en-tête. Les résultats sont mis en cache 5 minutes.
- Le graphe 3D récupère au maximum 80 commits par branche sur 8 branches.
- Pour augmenter les limites : brancher un PAT (source de données à modifier dans `src/api/github.ts`).
