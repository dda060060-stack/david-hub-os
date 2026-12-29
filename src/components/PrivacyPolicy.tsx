import React from 'react';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';

interface PrivacyPolicyProps {
  onBackHome: () => void;
}

const SECTIONS: { title: string; body: string }[] = [
  {
    title: '1. Présentation & responsable',
    body: "Hub TechGenie (https://david-hub-os.vercel.app) est une plateforme communautaire et étudiante dédiée au partage de ressources techniques, aux annonces, au Projet Génie Électrique et à la planification de rencontres & événements. Responsable et contact : dda060060@gmail.com.",
  },
  {
    title: '2. Authentification & données de compte',
    body: "La connexion par Google (nom, adresse e-mail et photo de profil si fournie) ou par e-mail / mot de passe est gérée directement par Firebase Authentication (Google). Ces données servent uniquement à identifier votre compte, créer vos salles et gérer vos droits d'accès. Aucune donnée personnelle n'est vendue, louée ou utilisée à des fins publicitaires.",
  },
  {
    title: '3. Données du module « Planification de rencontres & événements »',
    body: "Lorsque vous participez à une salle (connecté ou invité), les informations saisies — prénom ou pseudo, filière / université / club (optionnel) et créneaux de disponibilité — sont enregistrées dans Firebase Firestore afin de calculer et d'afficher les disponibilités communes du groupe. Elles sont visibles par les personnes disposant du lien ou du code de la salle.",
  },
  {
    title: "4. Analyse IA d'emploi du temps",
    body: "Lorsque vous utilisez l'option « Scanner (IA) », votre image est compressée dans votre navigateur puis transmise temporairement à la fonction serveur (/api/parse-schedule) et à l'API Gemini (Google) uniquement pour détecter les horaires occupés. Aucune capture d'emploi du temps n'est stockée ni archivée sur les serveurs de Hub TechGenie.",
  },
  {
    title: '5. Stockage local (localStorage)',
    body: "Le navigateur conserve localement uniquement vos préférences d'interface (thème sombre / clair, fond 3D PCB ou grille 2D) et, en mode invité, un identifiant anonyme temporaire permettant de modifier vos propres disponibilités dans une salle. Lors d'une déconnexion, les données personnelles locales sont purgées.",
  },
  {
    title: '6. Vos droits & suppression des données',
    body: "Vous pouvez à tout moment demander l'accès, la rectification ou la suppression définitive de votre compte ou de vos données enregistrées en envoyant un e-mail à dda060060@gmail.com.",
  },
];

export const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ onBackHome }) => {
  return (
    <article className="mx-auto max-w-[780px] space-y-8 animate-appear">
      <div className="space-y-4 border-b border-line pb-6">
        <button
          type="button"
          onClick={onBackHome}
          className="hub-btn-secondary px-4 py-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à l’accueil
        </button>

        <div className="space-y-2 pt-2">
          <span className="hub-chip inline-flex items-center gap-1.5 font-mono">
            <ShieldCheck className="h-3 w-3" />
            Hub TechGenie
          </span>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg-strong sm:text-4xl">
            Politique de confidentialité
          </h1>
          <p className="font-mono text-xs text-fg-subtle">
            Dernière mise à jour : décembre 2026
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {SECTIONS.map((sec) => (
          <section key={sec.title} className="hub-card space-y-2 p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
              {sec.title}
            </h2>
            <p className="text-sm leading-relaxed text-fg-muted">{sec.body}</p>
          </section>
        ))}
      </div>

      <section className="hub-card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-fg-strong">Une question ou une demande de suppression ?</p>
          <p className="font-mono text-xs text-fg-muted">dda060060@gmail.com</p>
        </div>
        <a href="mailto:dda060060@gmail.com" className="hub-btn-blue shrink-0 px-5 py-2.5 text-xs">
          <Mail className="h-3.5 w-3.5" />
          Nous contacter
        </a>
      </section>
    </article>
  );
};
