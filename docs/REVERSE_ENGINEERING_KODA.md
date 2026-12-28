# Blueprint de Rétro-Ingénierie A à Z — `kodafrance.com`

Ce document synthétise l'analyse structurelle, visuelle, média et motion de **`https://kodafrance.com/`** (page d'accueil `/` + page secondaire `/ressources`, Desktop `1280×752` et Mobile `390×844`) et définit le plan de reconstruction locale pour **David HUB OS** sans aucun asset propriétaire ni hotlink externe.

---

## 1. Architecture Globale & Carte Complète des Sections

### Chrome Persistant
- **Calques de fond (`<body>`)** :
  1. **Canvas 3D PCB (`.stage-canvas`)** : scène Three.js plein écran fixe (`inset-0`), réagissant subtilement au scroll (`lenis`). *(Non reproduit tel quel en WebGL lourd dans David HUB OS — remplacé par une grille blueprint ultra-légère GPU-safe ou animation SVG locale.)*
  2. **Grille Blueprint 2D (`.backdrop-grid`)** : grille CSS `48px × 48px` (`1px`, couleur `fg` à `9%`) avec masque radial (`radial-gradient(100% 90% at 50% 35%, #000 50%, #00000059)`), activable via `data-backdrop="grid"`.
- **Header (`<header>`, fixe `73px`)** :
  - `fixed inset-x-0 top-0 z-50 border-b border-fg/10 bg-ink/75 backdrop-blur-md`
  - **Comportement au scroll** : reste strictement fixe à `73px` avec la même opacité/flou (`bg-ink/75 backdrop-blur-md`), sans rétrécissement ni masquage.
  - **Grille Desktop** : `shell grid grid-cols-[1fr_auto_1fr] items-center gap-6`
    - *Gauche* : Logo + déclencheur de recherche rapide (`Rechercher` + `<kbd>Ctrl K</kbd>`).
    - *Centre* : 5 liens pilules (`Accueil`, `Ressources`, `Actualités`, `Communauté`, `Glossaire`).
    - *Droite* : Toggle Thème (morph SVG soleil ↔ lune), Toggle Fond 3D/Grille, CTA pilule primaire.
  - **Mobile (`< lg`)** : Logo + icône recherche `40×40` + CTA compact + bouton menu hamburger `40×40` (croix 2 barres) ouvrant `<nav id="menu-mobile">`.
- **Points de progression de section (droite)** :
  - `fixed top-1/2 right-1.5 z-40 flex -translate-y-1/2 flex-col gap-1.5 md:right-3`
  - 6 points cliquables suivant la section active au scroll.

### Cartographie des Sections (`<main id="contenu">`, `/` — ~`6725px`)

| # | Section | Layout exact | Composants & Hiérarchie |
|---|---|---|---|
| **0** | **Hero** (`min-h-svh`, `pt: 120px`, `pb: 64px`) | Flex centré verticalement | `<h1>` 3 lignes (`font-wide`, `clamp(2.4rem, 1.2rem+4vw, 5rem)`, `leading-[0.92]`, `125%` stretch), sous-titre `max-w-[56ch]`, CTA pilule principal (`rotate(~2deg)`), 7 chips pilules `rounded-full` en bas. |
| **1** | **Proposition de valeur** (`py-20`) | En-tête `border-b pb-8` + Grille `md:grid-cols-2 lg:grid-cols-3 gap-4` | 3 cartes `.spotlight` (`rounded-2xl p-7 md:p-8`) : icône `size-9 rounded-xl` + label mono + `<h3>` + description + 3 puces check + lien étiré `after:inset-0`. |
| **2** | **Ressources** (`py-20`) | En-tête avec `.link-arrow` + Split `lg:grid-cols-12 gap-4` | Col. gauche `col-span-7` : carte vedette asymétrique `sm:grid-cols-[2fr_3fr]` (`16/9` + badges + `<h4>` + extrait) + carte exploration collage `min-h-80`. Col. droite `col-span-5` : liste de 7 domaines (`rounded-xl border px-4 py-3`). |
| **3** | **Actualités / Événements** (`py-20`) | En-tête + Split `lg:grid-cols-12 gap-4` | Col. gauche `col-span-7` : 5 cartes horizontales `grid-cols-[4.5rem_1fr_auto] gap-4 p-4` (vignette `72×72` carrée + titre + pill mono + date/lieu + flèche). Col. droite `col-span-5` : 2 cartes promo empilées. |
| **4** | **Communauté & Assistant** (`py-20`) | En-tête + Aperçu interactif + Carte `.spotlight` | Fenêtre simulée (sidebar `256px` + flux messages), suivie d'une carte horizontale (`96×96` avatar + titre + badge `APP` + description). |
| **5** | **Marquee & CTA final** (`pt-24 pb-24 md:pb-36`) | Ruban plein écran `-rotate-2` + Bloc centré | Marquee infini `28s linear`, grand `<h2>`, sous-titre, CTA pilule géant (`h-20 md:h-24 border-2`) avec remplissage montant et mascotte spring. |
| **Footer** | **Pied de page** (`min-h-[calc(100svh-70px)]`) | Grille `md:grid-cols-12 gap-12 py-14` + SVG PCB central + barre légale | `col-span-5` (Logo + état des services avec points latence), `col-span-2` (Nav), `col-span-2` (Communauté), `col-span-3` (Réseaux/Infos) + fond circuit SVG animé + barre légale `border-t py-6`. |

### Page secondaire observée (`/ressources`)
- Réutilise le même Header fixe `73px` (pilule active déplacée) et le Footer PCB.
- Sélecteur de mode en cartes collages (`md:enabled:hover:grow-[1.25]`), barre de tri pilule (`À la une / Populaires / Récentes`) + recherche, puis layout catalogue `lg:grid-cols-[17rem_minmax(0,1fr)] gap-8` (filtres `<aside>` pliables à gauche + grille `sm:grid-cols-2 xl:grid-cols-3` à droite).

---

## 2. Tableau des Design Tokens

| Catégorie | Token | Sombre (défaut) | Clair (`[data-theme="light"]`) |
|---|---|---|---|
| **Fond** | `--ink` | `#000000` | `#f6f2ea` |
| **Fond relevé** | `--ink-raised` | `#0a0a0c` | `#ede7dc` |
| **Surface carte** | `--surface` | `#121214` / `#2c2c2c` | `#fbf8f2` |
| **Surface interne** | `--surface-deep` | `#1b1b1f` / `#1e1e1e` | `#f0ebe1` |
| **Texte fort** | `--fg-strong` | `#ffffff` | `#0d0b08` |
| **Texte courant** | `--fg` | `#f4f4f5` | `#1c1915` |
| **Texte atténué** | `--fg-muted` | `#a3a3a8` | `#5c564c` |
| **Texte discret** | `--fg-subtle` | `#8a8a90` | `#6b6459` |
| **Accent principal** | `--accent` | `#c6d5fc` *(Periwinkle)* | `#3b5bdb` *(Cobalt)* |
| **Accent secondaire** | `--slate-accent` | `#7a81a1` *(Frost Blue)* | `#5c6485` |
| **CTA marque** | `--brand` | `#5865f2` | `#3b5bdb` |
| **Succès / En ligne** | `--success` | `#23a55a` | `#1b8749` |
| **Alerte** | `--warning` | `#f59e0b` | `#b45309` |
| **Danger** | `--danger` | `#f23f43` | `#c92a2e` |
| **Bordures** | `--line` / `--line-strong` | `fg 10%` / `white 22%` | `fg 11%` / `fg 22%` |
| **Typo Display** | `--font-wide` | `Mona Sans` (`800–900`, `stretch 112–125%`, `lh 0.92–1.05`) | idem |
| **Typo UI / Corps** | `--font-sans` | `Geist` (`400–600`, `lh 1.5–1.625`) | idem |
| **Typo Technique** | `--font-mono` | `Geist Mono` (`400–600`, `tabular-nums`) | idem |
| **Rayons** | `pill` / `card` / `inner` | `9999px` / `16px` / `12px` | idem |
| **Conteneur** | `--shell-max` / `--page-x` | `76rem` (`1216px`) / `clamp(1rem, 0.5rem+2vw, 2.5rem)` | idem |
| **Courbe Motion** | `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | idem |

---

## 3. Matrice des Médias & Proportions (`aspect-ratio`)

| Emplacement | Type | Ratio / Taille | Conteneur & Rayon | `object-fit` | Overlays / Effets |
|---|---|---|---|---|---|
| **Fond global** | `<canvas>` / CSS grid | Plein écran | `fixed inset-0` | N/A | Grille `48×48px` avec masque radial |
| **Icônes de cartes** | Inline `<svg>` (`lucide`) | `1:1` (`16–20px`) | Boîte `36×36px` `rounded-xl border` | N/A | Accent `--accent` |
| **Carte ressource vedette** | Média / Vignette | `16/9` (`aspect-video`) | `rounded-xl` dans grille `2fr/3fr` | `object-cover` | Badges mono à côté + soulignement titre |
| **Cartes catalogue (3-col)** | Média / Vignette | `16/9` (`aspect-video`) | `rounded-xl bg-fg/5` | `object-cover` | Badge durée bas-droite + `scale-[1.03]` au survol |
| **Cartes événements / tâches** | Vignette / Logo | `1:1` (`72×72px`) | `rounded-xl border` | `object-cover` | Badge mono type + `.spotlight` |
| **Avatars / Profils** | Image / Initiales | `1:1` (`20–96px`) | `rounded-full` (`rounded-2xl` mascotte) | `object-cover` | Badge rôle / statut en ligne |
| **Circuit décoratif Footer** | Inline `<svg>` | Pleine largeur (`min-h-60`) | `absolute inset-0` | N/A | Impulsions lumineuses discrètes au survol |

---

## 4. Matrice des Animations & Chorégraphie Motion

| Élément | Déclencheur | Propriétés CSS / JS | Durée | Courbe (`easing`) |
|---|---|---|---|---|
| **Spotlight sur cartes (`.spotlight`)** | `pointermove` + `:hover` | `--x`, `--y`, `::before` radial fill, `::after` border mask, `translateY(-3px)`, `border-color` | `300ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Révélation au scroll (`<RevealOnScroll>`)** | `IntersectionObserver` (`once`) | `opacity: 0 → 1`, `translateY(20px) → 0`, `filter: blur(4px) → 0` | `500–600ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Boutons pilules (`.pill` / CTA)** | `:hover` / `:active` | `translateY(-1px)` / `scale(0.97)` + `background-color` | `180ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Entrée de vue / filtre (`appear`)** | Changement d'onglet / filtre | `opacity: 0 → 1`, `translateY(12px) → 0` | `350ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Toggle Thème (soleil ↔ lune)** | Clic | `rotate`, `scale`, `opacity` sur `<svg>` | `500ms` / `300ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Toggle Grille `48px`** | Clic | `opacity` du calque `.backdrop-grid` | `400ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Palette de commande (`Ctrl K`)** | Raccourci `Ctrl/⌘+K` ou clic | `<dialog>` backdrop blur `6px` + panel `translateY(8px) → 0`, `opacity: 0 → 1` | `220ms` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Bandeau défilant (`marquee`)** | Continu (optionnel) | `transform: translateX(-50%)` | `28s` | `linear infinite` |
| **Accessibilité** | `prefers-reduced-motion: reduce` | Toutes transitions/animations désactivées (`0.01ms !important`), contenu immédiatement visible | — | — |

---

## 5. Audit du Dépôt Local (`david-hub-os`)

### Stack actuelle (`package.json`)
- **Framework** : React `18.3.1` + TypeScript `5.7.2` + Vite `6.0.5`
- **Styles** : Tailwind CSS `3.4.17` + PostCSS + Autoprefixer
- **Icônes** : `lucide-react` `0.469.0`
- **Backend / Cloud** : `firebase` `11.1.0` (Auth + Firestore, fallback `localStorage`)
- **Librairies d'animation** : **Aucune** (architecture CSS + GPU pure recommandée pour garder le bundle léger).

### État actuel après la Phase 1 (Tokens)
- ✅ `src/styles/tokens.css` en place (double thème `#000000`/`#c6d5fc` ↔ `#f6f2ea`/`#3b5bdb`, `Mona Sans` + `Geist` + `Geist Mono`, 0 cliché néon `#00E5FF`).
- ⏳ **Manquant pour atteindre le niveau complet de `kodafrance.com`** :
  1. `src/styles/motion.css` centralisant `--ease-out`, `.spotlight` (lueur de curseur + bordure masquée `1px`), `.reveal` (scroll-reveal fail-safe), `.link-arrow`, `.theme-icon` morph et `.backdrop-grid` avec masque radial.
  2. Composants réutilisables `src/components/SpotlightCard.tsx` et `src/components/RevealOnScroll.tsx` (avec garde-fou `IntersectionObserver` + fallback immédiat `prefers-reduced-motion` et défilement rapide).
  3. **Palette de recherche rapide `Ctrl K` (`src/components/CommandPalette.tsx`)** permettant de rechercher instantanément un cours, une évaluation, un carnet NotebookLM, une tâche CGE ou de naviguer entre les onglets — signature UX majeure de `kodafrance.com`.
  4. **Mini-pied de page technique (`Footer`)** inspiré de Koda : état du stockage (`Mode Local` / `Cloud Firestore` avec pastille de statut), raccourcis de navigation et ligne de séparation `border-t`.
  5. **Vignettes structurées `aspect-video` / `aspect-square`** sur les cartes NotebookLM (aperçus locaux CSS géométriques propres, sans hotlink) et transitions animées soleil ↔ lune sur le sélecteur de thème.

---

## 6. Plan de Reconstruction Détaillé (Prochaine étape après validation)

1. **Créer `src/styles/motion.css`** (importer dans `src/index.css`) :
   - `.spotlight` (radial glow au curseur + bordure masquée `1px`, lift `-2px`)
   - `.reveal` / `.reveal.is-visible` (scroll-reveal GPU-only, zéro élément bloqué à `opacity: 0`)
   - `.link-arrow` (flèche animée `+2px, -2px`)
   - `.backdrop-grid` enrichi du masque radial doux de `kodafrance.com`
   - `.theme-icon` (animation de rotation/scale soleil ↔ lune)
   - Règles `prefers-reduced-motion: reduce` complètes.
2. **Créer les primitives UI réutilisables** :
   - `src/components/SpotlightCard.tsx` (suivi `--x` / `--y` via `onPointerMove`, zéro re-render React).
   - `src/components/RevealOnScroll.tsx` (fail-safe scroll rapide + fallback sans `IntersectionObserver`).
   - `src/components/CommandPalette.tsx` (modale `Ctrl K` recherchant dans les cours, évaluations, carnets, projets/tâches CGE et commandes rapides).
3. **Intégrer dans la coquille & les modules** :
   - `Layout.tsx` : ajouter le bouton `Rechercher` + `<kbd>Ctrl K</kbd>`, l'icône morph thème, et le footer technique minimaliste (statut live Local/Firestore + liens).
   - `Dashboard.tsx` & modules (`AcademicModule`, `NotebookModule`, `CgeModule`, `FocusModule`) : remplacer les cartes statiques clés par `<SpotlightCard>` + `<RevealOnScroll>` et ajouter des en-têtes visuels `aspect-video` locaux sur les carnets NotebookLM.
4. **Protocole de tests complet** :
   - `npm run typecheck` + `npm run build` (0 erreur).
   - Test **scroll rapide** (aucune carte bloquée à `opacity: 0`).
   - Test **`Ctrl K`** (ouverture, filtrage live, fermeture `Escape`).
   - Test **responsive `320px / 768px / 1280px`** (0 `overflow-x`).
   - Test **`prefers-reduced-motion`**.

---

## 7. Addendum — Spécification du Preloader (Séquence d'ouverture)

### Analyse de référence (`kodafrance.com`)
- **Structure** : écran plein-écran fixe (`.milk-loader`) affichant le logo / libellé *"Chargement du site"*, un compteur en pourcentage et une jauge de remplissage animée par vague liquide (`.milk-fill`, `@keyframes milk-wave 1.4s linear infinite`).
- **Sortie (`.milk-loader[data-phase=leaving]`)** : fondu de l'overlay (`opacity: 0`), zoom subtil (`scale: 1.12`) et léger flou (`blur(6px)`) sur `0.7s cubic-bezier(0.22, 1, 0.36, 1)`.

### Implémentation locale (`src/components/Preloader.tsx` + `src/styles/motion.css`)

| Instant (`t`) | État (`data-phase`) | Effet visuel | Courbe / Sécurité |
|---|---|---|---|
| `t = 0 ms` | `loading` | Vérification `prefers-reduced-motion` et `sessionStorage` (`david-hub-os::preloader-seen`). Si déjà vu ou réduit → démontage immédiat. | Skip instantané |
| `0 → 1150 ms` | `loading` | Logo `/assets/brand/logo.svg` (`object-contain`, repli typographique sur `onError`) + barre `.milk-fill-bar` animée (`0% → 100%`) + compteur `Geist Mono` (`tabular-nums`). | `requestAnimationFrame` + `milkWaveShift 1.4s linear infinite` |
| `1150 ms` (max `1500 ms`) | `leaving` | `opacity: 1 → 0`, enfant `scale(1) → scale(1.08)` + `blur(0) → blur(6px)`, `pointer-events: none`. | `0.6s cubic-bezier(0.22, 1, 0.36, 1)` |
| `1800 ms` (max **`2200 ms`**) | `done` | Composant démonté (`return null`), page interactive sans blocage. | Hard timeout `2200ms` anti-blocage |

### Inventaire complet des médias à importer
Voir la checklist détaillée et actionnable dans **[`docs/ASSETS_TO_IMPORT.md`](./ASSETS_TO_IMPORT.md)** (structure `public/assets/brand/`, `public/assets/hero/`, `public/assets/sections/`).

