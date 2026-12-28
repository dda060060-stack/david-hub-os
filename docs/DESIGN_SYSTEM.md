# Design System — David HUB OS (Extraction `kodafrance.com`)

Ce document formalise le système de design extrait de la référence visuelle **`kodafrance.com`** et adapté localement à **David HUB OS**. Aucun asset propriétaire ni URL externe (hotlink) vers `kodafrance.com` n'est utilisé.

---

## 1. Palette chromatique (Double thème Sombre / Clair)

Toutes les couleurs sont exposées sous forme de canaux RGB dans [`src/styles/tokens.css`](../src/styles/tokens.css) pour permettre l'usage des opacité-modifiers Tailwind (`bg-ink/75`, `border-fg/10`, `bg-accent/15`, etc.) sans aucune valeur hexadécimale codée en dur dans les composants.

| Token | Mode Sombre (défaut) | Mode Clair (`[data-theme="light"]`) | Ratio WCAG estimé | Rôle |
|---|---|---|---|---|
| `--color-ink` | `#000000` | `#f6f2ea` | — | Fond principal `html` / `body` |
| `--color-ink-raised` | `#0a0a0c` | `#ede7dc` | — | Zone surélevée / barre latérale |
| `--color-surface` | `#121214` | `#fbf8f2` | — | Cartes et panneaux principaux |
| `--color-surface-deep` | `#1b1b1f` | `#f0ebe1` | — | Champs, sous-cartes, badges neutres |
| `--color-fg-strong` | `#ffffff` | `#0d0b08` | **21:1** / **17.4:1** | Titres majeurs (`h1`–`h3`), valeurs KPI |
| `--color-fg` | `#f4f4f5` | `#1c1915` | **19.1:1** / **15.8:1** | Texte courant |
| `--color-fg-muted` | `#a3a3a8` | `#5c564c` | **8.2:1** / **6.4:1** | Descriptions, sous-titres (AA+) |
| `--color-fg-subtle` | `#8a8a90` | `#6b6459` | **6.1:1** / **5.1:1** | Métadonnées, placeholders (AA) |
| `--color-accent` | `#c6d5fc` *(Periwinkle)* | `#3b5bdb` *(Cobalt)* | **13.9:1** / **5.5:1** | Accent principal, liens actifs, focus |
| `--color-accent-ink` | `#0a0e1a` | `#ffffff` | **14.2:1** / **5.5:1** | Texte sur fond `--color-accent` |
| `--color-accent-hover` | `#dce5fe` | `#2f4bc4` | — | Survol bouton primaire |
| `--color-slate` | `#7a81a1` *(Frost Blue)* | `#5c6485` | — | Accent secondaire technique |
| `--color-brand` | `#5865f2` | `#3b5bdb` | — | Accent fort (indicateurs spécifiques) |
| `--color-success` | `#23a55a` | `#1b8749` | **6.3:1** / **4.7:1** | Validé, maîtrisé, en ligne |
| `--color-warning` | `#f59e0b` | `#b45309` | **9.6:1** / **4.6:1** | Alerte, échéance prioritaire |
| `--color-danger` | `#f23f43` | `#c92a2e` | **5.2:1** / **5.2:1** | Erreur, suppression, retard |
| `--color-line` | `rgb(244 244 245 / 0.10)` | `rgb(28 25 21 / 0.11)` | — | Bordure fine `1px` |
| `--color-line-strong` | `rgb(255 255 255 / 0.22)` | `rgb(28 25 21 / 0.22)` | — | Bordure interactive / survol |

---

## 2. Typographie

Chargement non bloquant via `display=swap` et polices de secours système propres (`system-ui`, `Arial`, `ui-monospace`) garantissant une mise en page stable même hors connexion.

| Rôle | Famille | Graisses | Taille / Échelle | `line-height` | `letter-spacing` |
|---|---|---|---|---|---|
| Titres d'affichage (`h1`, Hero) | `Mona Sans` | `800` | `clamp(1.65rem, 1.15rem + 1.4vw, 2.35rem)` | `1.05` | `-0.025em` |
| Titres de section (`h2`) | `Mona Sans` | `700` | `1.125rem` – `1.375rem` | `1.15` | `-0.02em` |
| Sous-titres / Cartes (`h3`) | `Geist` | `600` | `1rem` – `1.0625rem` | `1.35` | `-0.015em` |
| Corps de texte (`body`, `p`) | `Geist` | `400–500` | `0.875rem` – `1rem` | `1.5` – `1.625` | `normal` |
| Navigation / Boutons | `Geist` | `500–600` | `0.875rem` (`14px`) | `1.4` | `normal` |
| Chiffres, horaires, minuteur, badges | `Geist Mono` | `400–600` | `0.6875rem` – `0.75rem` | `1.33` | `tabular-nums` |

---

## 3. Mise en page, Formes & Élévation

- **Conteneur principal (`.shell`)** : `max-width: 76rem` (`1216px`), marges latérales fluides `--page-x: clamp(1rem, 0.5rem + 2vw, 2.5rem)`.
- **Gouttières & grille Bento** : `gap: 1rem` (`16px`), grille de fond blueprint optionnelle `48px × 48px` (`--color-fg` à `7%`).
- **Rayons de bordure (`border-radius`)** :
  - **Pilules (`9999px`)** : navigation, boutons d'action, filtres, badges.
  - **Cartes (`1rem` / `16px`)** : conteneurs principaux `.hub-card`.
  - **Contrôles & sous-cartes (`0.75rem` / `12px`)** : champs `.hub-input`, `.hub-select`, éléments internes.
- **Élévation** : surfaces plates bordées `1px solid var(--color-line)` avec léger flou de fond (`backdrop-blur-md`). Aucune ombre néon diffuse.
- **Transitions** : `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` (`180ms`–`300ms`), lift subtil au survol (`translateY(-1px)`), désactivation automatique sous `@media (prefers-reduced-motion: reduce)`.
- **Focus clavier** : `outline: 2px solid rgb(var(--accent)); outline-offset: 3px`.

---

## 4. Clichés « IA » supprimés

1. Suppression intégrale du cyan néon générique `#00E5FF` codé en dur dans tous les composants.
2. Suppression des halos lumineux artificiels (`shadow-glow`, `shadow-glow-emerald`).
3. Suppression des dégradés radiaux cyan/émeraude de fond d'écran.
4. Suppression de la barre de progression en dégradé néon (`from-[#00E5FF] to-[#10B981]`).
5. Remplacement des classes codées en dur (`bg-[#0B0F17]`, `bg-[#131A26]`, `text-slate-*`, `border-white/[0.07]`) par des tokens sémantiques (`bg-ink`, `bg-surface`, `text-fg`, `border-line`).
6. Remplacement de la police par défaut `Inter` par le triptyque **`Mona Sans` + `Geist` + `Geist Mono`**.
7. Adoption des **boutons/badges pilules (`rounded-full`)** et ajout de la **bascule Sombre / Clair** + **grille blueprint `48px`**.
