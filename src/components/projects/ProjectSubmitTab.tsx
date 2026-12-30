import React, { useState } from 'react';
import { ArrowUpRight, Check, ClipboardList, Copy, MessageCircle, QrCode } from 'lucide-react';
import { PROJECT_CONTACT, buildWhatsAppUrl } from '../../config/contact';
import { isSafeHttpsUrl } from '../../utils/imageUpload';

type SubmitKind =
  | 'Proposer un projet'
  | 'Partager une idée'
  | 'Rejoindre une équipe'
  | 'Rejoindre le club'
  | 'Formation / Conférence / Rencontre';

interface SubmitKindMeta {
  id: SubmitKind;
  fieldLabel: string;
  placeholder: string;
  intro: string;
}

const SUBMIT_KINDS: SubmitKindMeta[] = [
  {
    id: 'Proposer un projet',
    fieldLabel: 'Titre du projet (optionnel)',
    placeholder: 'Ex : Station météo connectée LoRa',
    intro: 'Je souhaite proposer un projet technique à Hub TechGenie.',
  },
  {
    id: 'Partager une idée',
    fieldLabel: 'Sujet de votre idée (optionnel)',
    placeholder: 'Ex : Banc de test solaire portable',
    intro: 'Je souhaite partager une idée ou une suggestion.',
  },
  {
    id: 'Rejoindre une équipe',
    fieldLabel: 'Nom du projet visé (optionnel)',
    placeholder: 'Ex : Nom d’un projet en cours',
    intro: 'Je souhaite rejoindre une équipe sur un projet en cours.',
  },
  {
    id: 'Rejoindre le club',
    fieldLabel: 'Pôle ou domaine d’intérêt (optionnel)',
    placeholder: 'Ex : Prototypage, Formations, Communication',
    intro: 'Je souhaite adhérer au Club Génie Électrique.',
  },
  {
    id: 'Formation / Conférence / Rencontre',
    fieldLabel: 'Session ou thème souhaité (optionnel)',
    placeholder: 'Ex : Atelier KiCad, conférence solaire…',
    intro: 'Je suis intéressé(e) par une formation, conférence ou rencontre.',
  },
];

export const ProjectSubmitTab: React.FC = () => {
  const [kind, setKind] = useState<SubmitKind>('Proposer un projet');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [qrHidden, setQrHidden] = useState(false);
  const [showIframe, setShowIframe] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeMeta = SUBMIT_KINDS.find((k) => k.id === kind) ?? SUBMIT_KINDS[0];

  const hasFormUrl = Boolean(
    PROJECT_CONTACT.googleFormUrl && isSafeHttpsUrl(PROJECT_CONTACT.googleFormUrl)
  );

  const composedMessage = [
    `Bonjour Hub TechGenie,`,
    activeMeta.intro,
    `Objet : ${kind}`,
    title.trim() ? `Précision : ${title.trim()}` : '',
    message.trim() ? `Message : ${message.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref = buildWhatsAppUrl(composedMessage);

  const handleCopyFormLink = async () => {
    if (!hasFormUrl) return;
    try {
      await navigator.clipboard.writeText(PROJECT_CONTACT.googleFormUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored cleanly
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      {/* Card 1: Direct WhatsApp */}
      <section className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 sm:rounded-3xl sm:p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-deep text-fg-strong">
              <MessageCircle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
                WhatsApp direct
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-fg-muted sm:text-sm">
                Soumettez un projet, partagez une idée, rejoignez une équipe, adhérez au club ou
                posez une question rapidement.
              </p>
            </div>
          </div>

          {/* 5 quick pills */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type de demande">
            {SUBMIT_KINDS.map((option) => {
              const active = option.id === kind;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setKind(option.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-fg-strong text-ink'
                      : 'border border-line bg-surface-deep text-fg-muted hover:border-line-strong hover:text-fg-strong'
                  }`}
                >
                  {option.id}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="hub-label">{activeMeta.fieldLabel}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={activeMeta.placeholder}
                className="hub-input"
              />
            </div>

            <div>
              <label className="hub-label">Votre message</label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Décrivez brièvement votre idée, votre objectif, vos disponibilités ou vos compétences…"
                className="hub-input resize-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hub-btn-blue w-full justify-center"
          >
            Envoyer sur WhatsApp
            <ArrowUpRight className="h-4 w-4" />
          </a>

          {/* Optional QR code shown on desktop only if file exists */}
          {!qrHidden && (
            <div className="hidden items-center gap-3 rounded-xl border border-line bg-surface-deep/60 p-3 md:flex">
              <img
                src={PROJECT_CONTACT.whatsappQrPath}
                alt="QR Code WhatsApp Hub TechGenie"
                onError={() => setQrHidden(true)}
                className="h-16 w-16 shrink-0 rounded-lg bg-white p-1 object-contain"
              />
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-strong">
                  <QrCode className="h-3.5 w-3.5 text-fg-subtle" />
                  Scanner depuis un téléphone
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-fg-muted">
                  Ouvrez la conversation directement sur mobile.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Card 2: Conditional Membership & Request Form */}
      <section className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 sm:rounded-3xl sm:p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-deep text-fg-strong">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
                Formulaire d’adhésion &amp; de demande
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-fg-muted sm:text-sm">
                Dépôt structuré de projet, candidature d’équipe, adhésion au Club Génie Électrique,
                inscription aux formations techniques, conférences, rencontres ou collaborations.
              </p>
            </div>
          </div>

          {hasFormUrl ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-fg-muted">
                Le formulaire s’adapte automatiquement à votre choix (champs obligatoires et
                optionnels) pour traiter rapidement votre projet ou votre demande.
              </p>
              {showIframe && (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  <iframe
                    src={PROJECT_CONTACT.googleFormUrl}
                    title="Formulaire d’adhésion et de demande Hub TechGenie"
                    className="h-[460px] w-full border-0"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface-deep/70 p-4">
              <p className="text-sm leading-relaxed text-fg-muted">
                Le formulaire sera activé prochainement — vous pouvez déjà soumettre votre projet ou
                rejoindre une équipe via WhatsApp juste à côté.
              </p>
            </div>
          )}
        </div>

        {hasFormUrl && (
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <a
              href={PROJECT_CONTACT.googleFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-btn-blue w-full justify-center sm:flex-1 sm:w-auto"
            >
              Ouvrir le formulaire
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => setShowIframe((prev) => !prev)}
              className="hub-btn-secondary w-full justify-center sm:w-auto"
            >
              {showIframe ? 'Masquer l’aperçu' : 'Aperçu intégré'}
            </button>
            <button
              type="button"
              onClick={handleCopyFormLink}
              className="hub-btn-secondary w-full justify-center sm:w-auto"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Lien copié
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copier le lien
                </>
              )}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
