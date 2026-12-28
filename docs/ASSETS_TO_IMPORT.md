# Checklist d'import des Assets Locaux — David HUB OS

Tous les médias sont centralisés localement dans **`public/assets/`** (zéro hotlink externe, zéro copie d'asset propriétaire de `kodafrance.com`).
Les fichiers de marque actuels sont des **placeholders SVG propres** prêts à être remplacés directement en conservant le même nom de fichier.

---

## 1. Identité de marque (`public/assets/brand/`)

| Nom du fichier attendu | Emplacement sur le site | Dimensions / Ratio recommandé | Format optimal | Rôle visuel & contraintes |
|---|---|---|---|---|
| `public/assets/brand/logo.svg` | **Preloader** (ouverture) & éventuellement en-tête | Vectoriel (~`220×48px`, ratio `~4.6:1`) ou min `440×96px` | `SVG` (ou `PNG` transparent) | Logo principal horizontal. Fond **transparent**. Doit rester lisible sur fond sombre (`#000000`) et clair (`#f6f2ea`). `object-contain`. |
| `public/assets/brand/logo-mono.svg` | **Header compact / Mobile / Footer** | `1:1` (`40×40px` à `128×128px`) | `SVG` monochrome | Variante icône/symbole seul (`currentColor` ou monochrome blanc/periwinkle). |
| `public/assets/brand/favicon.svg` | **Onglet navigateur** (`index.html`) | `1:1` (`32×32px` ou `512×512px`) | `SVG` (ou `PNG`/`ICO`) | Icône carrée compacte, fort contraste, coins arrondis `8px`. |

---

## 2. Section d'ouverture / Hero (`public/assets/hero/`) — *Optionnel*

| Nom du fichier attendu | Emplacement sur le site | Dimensions / Ratio recommandé | Format optimal | Rôle visuel & contraintes |
|---|---|---|---|---|
| `public/assets/hero/hero-backdrop.webp` | **Fond optionnel du Dashboard** (en remplacement ou complément de la grille `48px`) | `16:9` — `1920×1080px` | `WebP` (`< 250 kB`) | Texture sombre abstraite, photo technique ou schéma électrique subtil. `object-cover`. |
| `public/assets/hero/hero-loop.mp4` | **Arrière-plan vidéo muet optionnel** | `16:9` — `1280×720px` | `MP4` (`H.264`, `< 2 Mo`) | Boucle courte (5–10s), sans son, faible contraste pour préserver la lisibilité WCAG AA. |

---

## 3. Vignettes de cartes & Modules (`public/assets/sections/`) — *Optionnel*

Aujourd'hui, les cartes **NotebookLM** utilisent un **placeholder géométrique CSS `aspect-video` (`16:9`)** sans image externe. Dès que vous souhaitez importer vos propres visuels, déposez-les ici :

| Nom du fichier attendu | Emplacement sur le site | Dimensions / Ratio recommandé | Format optimal | Rôle visuel & contraintes |
|---|---|---|---|---|
| `public/assets/sections/notebook-automatisme.webp` | Carte NotebookLM *Formation en Automatisme* | `16:9` — `1280×720px` | `WebP` | Couverture technique (API/GRAFCET/schéma). `object-cover`. |
| `public/assets/sections/notebook-architecture.webp` | Carte NotebookLM *Architecture des Ordinateurs* | `16:9` — `1280×720px` | `WebP` | Visuel processeur / carte mère / bus système. `object-cover`. |
| `public/assets/sections/notebook-solaire.webp` | Carte NotebookLM *Domestic Solar Power Installation* | `16:9` — `1280×720px` | `WebP` | Panneaux solaires / schéma PV domestique. `object-cover`. |
| `public/assets/sections/notebook-anglais.webp` | Carte NotebookLM *Cours d'anglais Niveau zéro* | `16:9` — `1280×720px` | `WebP` | Visuel sobre d'apprentissage / notes. `object-cover`. |
| `public/assets/sections/cge-logo.webp` | Pôle **CGE – U-AUBEN** (bannière ou vignette) | `1:1` — `512×512px` | `WebP` ou `PNG` transparent | Logo officiel du Club Génie Électrique U-AUBEN. `object-contain`. |
| `public/assets/sections/cge-project-1.webp` | Carte projet CGE (ex. *Banc didactique solaire*) | `1:1` (`800×800px`) ou `16:9` (`1280×720px`) | `WebP` | Photo du montage / prototype réel. `object-cover`. |
| `public/assets/sections/profile-avatar.webp` | Avatar utilisateur (Sidebar / Modale Compte) | `1:1` — `256×256px` | `WebP` | Portrait carré, centré (`object-cover rounded-full`). |

---

## Comment remplacer votre logo immédiatement
1. Déposez votre fichier dans `public/assets/brand/logo.svg` (en écrasant le placeholder).
2. Remplacez `public/assets/brand/favicon.svg` par votre icône carrée.
3. Rechargez la page : pour revoir l'animation du **Preloader** (qui ne joue qu'une fois par session), ouvrez un onglet privé ou exécutez `sessionStorage.removeItem('david-hub-os::preloader-seen')` dans la console navigateur puis actualisez.

> **Garde-fou intégré** : si un fichier de logo est absent ou lent à charger, le `Preloader` affiche automatiquement le repli typographique **`David HUB OS`** et se ferme au bout de **`2.2s` maximum**.
