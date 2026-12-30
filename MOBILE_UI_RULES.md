# Règles UI Mobile-First (`320 px` – `430 px`) — `david-hub-os`

1. **Aucune largeur fixe ni overflow horizontal :** grilles fluides `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`, `min-w-0` sur les enfants flex/grid, `break-words` / `overflow-wrap: anywhere` sur textes longs, URLs et références.
2. **Images, miniatures & affiches (`4:5` et `16:9`) :**
   - Cartes / listes : `w-full max-w-full` avec ratio fidèle (`aspect-[16/9]` pour paysage, `aspect-[4/5]` ou `object-contain` pour portrait — ne jamais couper texte ou logos).
   - Détail / modales / visionneuse : `object-contain max-h-[80dvh] w-auto mx-auto` + fallback sobre sur image absente/en erreur.
3. **Onglets, filtres & boutons tactiles :**
   - Barres d'onglets/catégories : `flex-nowrap overflow-x-auto pb-1` sur mobile (zéro orphelin serré).
   - Groupes de CTA : `flex-col sm:flex-row` avec `w-full sm:w-auto` et hauteur tactile `>= 40 px`.
4. **Modales & formulaires :**
   - Modales : `w-[calc(100%-1.5rem)] max-h-[90dvh] overflow-y-auto`, en-tête/fermeture `sticky`, scroll arrière-plan verrouillé.
   - Formulaires : `1` colonne sur mobile (`grid-cols-1 sm:grid-cols-2`), champs `text-base sm:text-sm` (`>= 16 px` sur mobile pour bloquer le zoom auto iOS).
5. **Contenus techniques riches :**
   - Iframes vidéo/PDF : `w-full max-w-full aspect-[16/9]` + bouton explicite **Ouvrir / Télécharger**.
   - Tableaux (BOM, devis Electrolab, impression 3D) & blocs `<pre>`/`<code>` : toujours dans `overflow-x-auto w-full max-w-full`.
6. **Bannière Hero & Footer :** pagination/contrôles **sous** l'image (zéro chevauchement), `isolate overflow-hidden` sur la bannière, slogan en 2 lignes équilibrées sur `< sm` (`Électronique · Robotique` / `Automatisme · Électricité`).
7. **Fichiers protégés :** ne jamais modifier `index.html` (`google-site-verification` / balises meta), `firestore.rules`, `src/components/PrivacyPolicy.tsx` ni `src/config/contact.ts`.
