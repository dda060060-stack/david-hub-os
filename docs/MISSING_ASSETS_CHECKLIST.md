# Checklist des éléments restants à fournir — Hub TechGenie (`david-hub-os`)

Les **4 assets officiels Hub TechGenie** sont déjà intégrés et actifs :
- ✅ `public/assets/brand/logo-mark.png` *(Preloader, Favicon, Header sombre & mobile)*
- ✅ `public/assets/brand/logo-horizontal.png` *(Navbar en mode clair)*
- ✅ `public/assets/brand/og-square.png` *(Avatar footer, Apple Touch Icon & `og:image`)*
- ✅ `public/assets/hero/hero-cover.webp` *(Bannière 16:9 officielle convertie en WebP `1920×1080` — Hero Dashboard & `twitter:image`)*

---

## 1. Visuels optionnels à ajouter (`public/assets/sections/`)

| Fichier recommandé | Emplacement | Ratio / Taille | Format |
|---|---|---|---|
| `public/assets/sections/notebook-automatisme.webp` | Carnet *Formation en Automatisme* | `16:9` (`1280×720px`) | `WebP` |
| `public/assets/sections/notebook-architecture.webp` | Carnet *Architecture des Ordinateurs* | `16:9` (`1280×720px`) | `WebP` |
| `public/assets/sections/notebook-solaire.webp` | Carnet *Domestic Solar Power Installation* | `16:9` (`1280×720px`) | `WebP` |
| `public/assets/sections/notebook-anglais.webp` | Carnet *Cours d'anglais Niveau zéro* | `16:9` (`1280×720px`) | `WebP` |
| `public/assets/sections/cge-logo.webp` | Logo officiel **CGE – U-AUBEN** | `1:1` (`512×512px`) | `PNG`/`WebP` transparent |
| `public/assets/sections/cge-project-1.webp` | Photo réelle *Banc didactique solaire* | `16:9` (`1280×720px`) | `WebP` |
| `public/assets/sections/profile-avatar.webp` | Portrait personnel (Sidebar / Profil) | `1:1` (`256×256px`) | `WebP` |

*(En attendant, l'application affiche des aperçus géométriques CSS `16:9` locaux propres sans aucune image cassée.)*

---

## 2. Contenus & Configuration à renseigner pour le 100 % production

1. **Vrais liens NotebookLM** : remplacer les URL génériques `https://notebooklm.google.com/` par les liens directs de chacun de vos carnets (modifiable directement dans l'onglet **NotebookLM** de l'app).
2. **Données académiques réelles** : mettre à jour vos vrais horaires, salles, enseignants et dates d'examens dans **Académique** (les données actuelles sont un jeu de démonstration réaliste).
3. **Liens sociaux / contact Hub TechGenie** *(optionnel)* : `@hubtechgenie` (YouTube, Instagram, TikTok, Discord, GitHub, email de contact) si vous souhaitez les afficher dans le footer.
4. **Clés Firebase (`VITE_FIREBASE_*`)** : à renseigner dans `.env` (ou sur Vercel / Netlify / Cloud Run) si vous souhaitez activer l'authentification Google/Email et la synchronisation **Cloud Firestore** temps réel à la place du `localStorage` local.
