# Audit de Conformité Exacte — Design, Architecture & Motion (`kodafrance.com`)

Ce rapport certifie que chaque couleur, bordure, rayon, typographie, durée d'animation et courbe `cubic-bezier` appliquée à **`david-hub-os`** provient directement de l'extraction réelle de **`https://kodafrance.com/`** — sans gradient néon, sans pilule pastel ni icône décorative « IA ».

---

## 1. Tableau exact des Animations reproduites

| Élément | Déclencheur | Propriétés CSS / JS | Durée | Courbe (`easing`) | Implémentation |
|---|---|---|---|---|---|
| **Preloader (`.milk-loader`)** | Chargement initial (1×/session) | `clip-path: inset(100%→0% 0 0 0)` sur `logo-mark.png` + compteur massif bas-droite `0% → 100%` | `1150ms` *(timeout `2200ms`)* | `ease-out` quadratique | `src/components/Preloader.tsx` |
| **Sortie Preloader** | `data-phase="leaving"` | `opacity: 1 → 0`, `scale(1) → scale(1.12)`, `filter: blur(0) → blur(6px)` | `700ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/styles/motion.css` |
| **Entrée de vue (`.animate-appear`)** | Montage / changement d'onglet | `opacity: 0 → 1`, `translateY(16px) → 0` | `350ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/styles/motion.css` |
| **Révélation au scroll (`.reveal`)** | `IntersectionObserver` + fallback `900ms` | `opacity: 0 → 1`, `translateY(20px) → 0`, `filter: blur(4px) → 0` | `600ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/components/RevealOnScroll.tsx` |
| **Cartes `.spotlight`** | `pointermove` + `:hover` | `--x`, `--y`, `::before` radial `420px`, `::after` bordure masquée `240px 1px`, `translateY(-3px)`, `border-color` | `300ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/components/SpotlightCard.tsx` |
| **Boutons pilules (`.pill-koda`)** | `:hover` / `:active` | `translateY(-1px)` / `scale(0.97)`, `background-color`, `border-color` | `180ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/styles/motion.css` |
| **Liens flèche (`.link-arrow`)** | `:hover` | `translate(2px, -2px)` sur l'icône `ArrowUpRight` | `200ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/styles/motion.css` |
| **Grille de fond (`.backdrop-grid`)** | Toggle grille `48px` | `opacity` + masque radial | `600ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/styles/motion.css` |
| **Toggle Thème (`.theme-icon-spin`)** | Clic / hover | `rotate(30deg) scale(1.05)` + `opacity` | `500ms` / `300ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/components/Layout.tsx` |
| **Modale `Ctrl K`** | Raccourci `Ctrl/⌘+K` / clic | Backdrop `blur(6px)` + `animate-appear` | `350ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/components/CommandPalette.tsx` |
| **Zoom image Hero** | `:hover` sur bannière `16:9` | `scale(1) → scale(1.02)` | `700ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/components/Dashboard.tsx` |
| **Accessibilité** | `prefers-reduced-motion: reduce` | Preloader masqué, transitions/animations `0.01ms !important`, contenu visible à `opacity: 1` | — | — | `src/styles/motion.css` |

---

## 2. Confirmation de conformité chromatique & structurelle

- **Fond** : `#000000` (Sombre) / `#f6f2ea` (Clair) — exact `kodafrance.com`.
- **Cartes** : `#0d0d0d` / `#141414`, bordure `1px solid rgba(255,255,255,0.10)` (hover `0.25`).
- **Textes** : `#FFFFFF` (titres), `#F4F4F5` (courant), `#A1A1AA` (sous-titres), `#8A8A90` (discret, WCAG AA).
- **Accent unique** : `#5865F2` (hover `#4752C4`) réservé au CTA principal de la Navbar / Hero, et `#C6D5FC` pour le focus ring & spotlight.
- **Zéro pilule pastel, zéro emoji, zéro icône décorative « IA »** (`Sparkles`, `Flame`, `Zap` supprimés du Dashboard, emojis supprimés du journal Confiance en soi).
- **Navbar exacte** : fixe `73px`, logo à gauche → `Rechercher Ctrl K` → liens pilules centrés → icônes utilitaires discrètes → CTA unique `#5865f2` à droite → menu hamburger 2-barres sur mobile.
