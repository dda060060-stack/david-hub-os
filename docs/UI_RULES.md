# Règles UI non négociables — Hub TechGenie (`david-hub-os`)

Ces règles s'appliquent automatiquement à **chaque composant créé ou modifié**. Elles sont également synchronisées dans [`.cursorrules`](../.cursorrules).

## 1. Palette stricte
| Rôle | Valeur exacte | Token Tailwind / CSS |
|---|---|---|
| Fond principal | `#000000` | `bg-ink` / `--ink` |
| Surfaces / cartes | `#0D0D0D` / `#141414` | `bg-surface` / `bg-surface-deep` |
| Titres | `#FFFFFF` | `text-fg-strong` |
| Sous-titres / texte courant | `#A1A1AA` / `#F4F4F5` | `text-fg-muted` / `text-fg` |
| Bordures fines | `1px solid rgba(255, 255, 255, 0.08)` | `border-line` |
| CTA principal unique | `#5865F2` (hover `#4752C4`) | `hub-btn-brand` |

*(En mode clair `[data-theme="light"]`, les mêmes variables sémantiques basculent vers `#F6F2EA` / `#1C1915` / `#3B5BDB`.)*

## 2. Interdictions absolues
- **Zéro** badge jaune, orange, ambre ou pastel (`warning`, `amber`, `orange`, `emerald`, `cyan`).
- **Zéro** bordure latérale colorée (`border-l-2`, `border-l-4`, bande verticale colorée décorative).
- **Zéro** dégradé néon ou halo lumineux (`bg-gradient-*`, `shadow-glow`, `#00E5FF`).
- **Zéro** icône décorative type `Zap` (⚡), `Sparkles` (✨), `Flame` (🔥) ni emoji dans les libellés d'interface.

## 3. Priorités & Badges
- **Prioritaire (Haute / En cours / Actif / Maîtrisé)** :
  - Fond `#FFFFFF`, texte `#000000`, forme pilule (`rounded-full`) → classe **`.hub-chip-solid`**.
- **Secondaire (Moyenne / Basse / À faire / À revoir)** :
  - Fond `#18181B`, bordure fine `1px solid rgba(255, 255, 255, 0.10)`, texte `#A1A1AA`, forme pilule (`rounded-full`) → classe **`.hub-chip`**.

## 4. Composants & Motion
- Toujours privilégier `SpotlightCard`, `RevealOnScroll`, `.pill-koda`, `.link-arrow` et `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`.
- Respect systématique de `prefers-reduced-motion: reduce`.
