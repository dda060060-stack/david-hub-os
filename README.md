# David HUB OS

Plateforme web full-stack d'organisation académique, de révision **NotebookLM**, de gestion du **Club Génie Électrique (CGE – U-AUBEN)** et de concentration (**Pomodoro, Routine Réveil & Journal Confiance en soi**).

---

## ✨ Fonctionnalités

- **Identité visuelle « Mode sombre ingénieur »** : fond anthracite `#0B0F17`, cartes translucides `#131A26`, accents cyan électrique `#00E5FF`, vert validation `#10B981`, alertes ambre `#F59E0B`.
- **Responsive** : barre latérale fixe sur ordinateur et barre de navigation inférieure sur mobile/tablette.
- **Tableau de bord synthétique** :
  - Prochain cours (détection en direct selon l'heure et le jour)
  - Compte à rebours de la prochaine évaluation
  - Tâches prioritaires du CGE
  - Minuteur Focus compact synchronisé
  - Score de régularité du jour & série (streak)
- **Module Académique** : emploi du temps Lundi–Samedi (CRUD complet) + Évaluations & Devoirs avec compte à rebours dynamique en jours/heures.
- **Espace Révision & NotebookLM** : bibliothèque de carnets ouvrables en un clic (pré-remplie avec *Formation en Automatisme*, *Architecture des Ordinateurs*, *Designing a Domestic Solar Power Installation*, *Cours d'anglais Niveau zéro*), barre de progression et chapitres maîtrisés (`+/-`).
- **Pôle CGE – U-AUBEN** : gestion séparée des **Projets**, **Tâches Kanban** (*À faire / En cours / Terminées*), **Réunions & Comptes-rendus rapides**.
- **Centre Focus, Routine Réveil & Confiance en soi** :
  - Minuteur Pomodoro configurable (25/5 par défaut), mode plein écran anti-distraction, signal audio discret via **Web Audio API**, compteur de sessions quotidiennes.
  - Heure de réveil cible vs réelle, checklist d'habitudes personnalisable, calcul automatique du **streak**.
  - Journal quotidien (*1 victoire du jour*, *1 point à améliorer*, *objectif n°1 de demain*) avec historique.
- **Persistance unifiée** :
  - **Mode Cloud (Firebase Auth + Firestore)** en temps réel dès que les variables `VITE_FIREBASE_*` sont renseignées.
  - **Mode Local (`localStorage`)** automatique et complet sans aucune configuration requise.
  - Boutons **Export JSON**, **Import JSON** et **Réinitialiser les données** (restauration du jeu d'exemple).

---

## 🛠️ Stack technique

- **Frontend** : React 18, TypeScript, Vite 6, Tailwind CSS 3, Lucide Icons
- **Backend / Cloud** : Firebase Authentication (Google & Email/Mot de passe) + Cloud Firestore (règles de sécurité dans `firestore.rules`)
- **Conteneurisation** : `Dockerfile` + `nginx.conf` prêts pour **Antigravity Apps / Google Cloud Run (`.cloud.run`)**
- **Déploiement statique** : `vercel.json` et `netlify.toml` prêts à l'emploi

---

## 🚀 Lancement en local

### Prérequis
- [Node.js 20 LTS](https://nodejs.org/) (ou supérieur) et `npm`

### Étapes
```bash
# 1. Installer les dépendances
npm install

# 2. (Optionnel) Activer Firebase / Firestore
cp .env.example .env
# Renseignez les variables VITE_FIREBASE_* dans .env

# 3. Lancer le serveur de développement
npm run dev
```
L'application est ensuite accessible sur `http://localhost:5173`.

### Vérification TypeScript & Build de production
```bash
npm run typecheck
npm run build
npm run preview
```

---

## 🔐 Configuration Firebase (Optionnelle)

1. Créez un projet sur la [console Firebase](https://console.firebase.google.com/).
2. Activez **Authentication** (fournisseurs *Google* et/ou *Email/Mot de passe*).
3. Créez une base **Cloud Firestore**.
4. Déployez les règles de sécurité incluses :
   ```bash
   firebase deploy --only firestore:rules
   ```
5. Copiez la configuration web Firebase dans `.env` (ou dans les variables d'environnement de votre hébergeur) :
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

> **Note** : Si ces variables sont vides, l'application affiche le badge **« Mode Local »** et sauvegarde instantanément toutes vos actions dans `localStorage`.

---

## ☁️ Déploiement

### Option 1 : Antigravity Apps / Cloud Run (`.cloud.run`)
Le projet inclut un `Dockerfile` multi-étapes (build Vite + Nginx sur le port `8080`).
```bash
gcloud run deploy david-hub-os \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated
```
*(Passez vos variables `VITE_FIREBASE_*` en `--set-build-env-vars` si vous activez la synchronisation Firestore.)*

### Option 2 : Vercel
Importez le dossier / dépôt Git sur [Vercel](https://vercel.com/). Le fichier `vercel.json` configure automatiquement la build (`npm run build`, dossier `dist`) et les redirections SPA. Ajoutez vos variables `VITE_FIREBASE_*` dans *Settings → Environment Variables*.

### Option 3 : Netlify
Importez le projet sur [Netlify](https://www.netlify.com/). Le fichier `netlify.toml` prend en charge la build et la redirection SPA (`/* -> /index.html`). Ajoutez vos variables `VITE_FIREBASE_*` dans *Site configuration → Environment variables*.
