import React, { useState } from 'react';
import { ArrowUpRight, ClipboardList, MessageCircle, QrCode } from 'lucide-react';
import { PROJECT_CONTACT, buildWhatsAppUrl } from '../../config/contact';
import { isSafeHttpsUrl } from '../../utils/imageUpload';

type SubmitKind = 'Proposer un projet' | 'Partager une idée' | 'Rejoindre une équipe';

const SUBMIT_KINDS: SubmitKind[] = [
  'Proposer un projet',
  'Partager une idée',
  'Rejoindre une équipe',
];

export const ProjectSubmitTab: React.FC = () => {
  const [kind, setKind] = useState<SubmitKind>('Proposer un projet');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [qrHidden, setQrHidden] = useState(false);
  const [showIframe, setShowIframe] = useState(false);

  const hasGoogleForm = Boolean(
    PROJECT_CONTACT.googleFormUrl && isSafeHttpsUrl(PROJECT_CONTACT.googleFormUrl)
  );

  const composedMessage = [
    `Bonjour Hub TechGenie,`,
    `Objet : ${kind}`,
    title.trim() ? `Projet / Titre : ${title.trim()}` : '',
    message.trim() ? `Message : ${message.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref = buildWhatsAppUrl(composedMessage);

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
                Proposez un projet, partagez une idée ou rejoignez une équipe rapidement.
              </p>
            </div>
          </div>

          {/* 3 quick pills */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type de demande">
            {SUBMIT_KINDS.map((option) => {
              const active = option === kind;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setKind(option)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-fg-strong text-ink'
                      : 'border border-line bg-surface-deep text-fg-muted hover:border-line-strong hover:text-fg-strong'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="hub-label">Titre ou projet visé (optionnel)</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Station météo connectée LoRa"
                className="hub-input"
              />
            </div>

            <div>
              <label className="hub-label">Votre message</label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Décrivez brièvement votre idée, votre objectif ou vos compétences…"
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

      {/* Card 2: Complete Google Forms */}
      <section className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 sm:rounded-3xl sm:p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-deep text-fg-strong">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
                Formulaire complet (Google Forms)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-fg-muted sm:text-sm">
                Dépôt structuré de projet, candidature d’équipe, adhésion ou inscription à une
                formation technique.
              </p>
            </div>
          </div>

          {hasGoogleForm ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-fg-muted">
                Remplissez le formulaire officiel pour nous transmettre tous les détails de votre
                proposition ou de votre profil.
              </p>
              {showIframe && (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  <iframe
                    src={PROJECT_CONTACT.googleFormUrl}
                    title="Formulaire Google Forms Hub TechGenie"
                    className="h-[420px] w-full border-0"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface-deep/70 p-4">
              <p className="text-sm leading-relaxed text-fg-muted">
                Le formulaire Google Forms sera activé prochainement — vous pouvez déjà soumettre
                votre projet ou rejoindre une équipe via WhatsApp juste à côté.
              </p>
            </div>
          )}
        </div>

        {hasGoogleForm && (
          <div className="mt-5 flex flex-wrap gap-2.5">
            <a
              href={PROJECT_CONTACT.googleFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-btn-blue flex-1 justify-center"
            >
              Ouvrir Google Forms
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => setShowIframe((prev) => !prev)}
              className="hub-btn-secondary"
            >
              {showIframe ? 'Masquer l’aperçu' : 'Aperçu intégré'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
