import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck2,
  CalendarPlus,
  Check,
  Copy,
  Link2,
  MessageSquare,
} from 'lucide-react';
import { Meeting } from '../../types';
import {
  buildWhatsappRecap,
  formatDayHeader,
  formatHourRange,
  getMeetingShareUrl,
} from '../../services/sync';
import {
  buildGoogleCalendarUrl,
  downloadMeetingIcs,
  getReminderAlarmTime,
} from '../../utils/ics';

interface SyncStepShareProps {
  meeting: Meeting;
  targetSlot: { dayIndex: number; startHour: number; durationHours: number } | null;
  availableCount: number;
  totalParticipants: number;
  isValidated: boolean;
  onBackToResults: () => void;
}

export const SyncStepShare: React.FC<SyncStepShareProps> = ({
  meeting,
  targetSlot,
  availableCount,
  totalParticipants,
  isValidated,
  onBackToResults,
}) => {
  const [copied, setCopied] = useState<'link' | 'text' | 'alarm' | null>(null);

  const shareUrl = getMeetingShareUrl(meeting.code);
  const recapText = buildWhatsappRecap(
    meeting,
    targetSlot,
    availableCount,
    totalParticipants,
    isValidated
  );
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(recapText)}`;

  const calendarParams = targetSlot
    ? {
        title: meeting.title,
        code: meeting.code,
        dayIndex: targetSlot.dayIndex,
        startHour: targetSlot.startHour,
        durationHours: targetSlot.durationHours,
        weekStart: meeting.weekStart,
        type: meeting.type,
        url: shareUrl,
        participantsCount: availableCount,
        totalParticipants,
      }
    : null;

  const googleCalendarUrl = calendarParams ? buildGoogleCalendarUrl(calendarParams) : null;
  const alarmTime30 = targetSlot ? getReminderAlarmTime(targetSlot.startHour, 30) : null;

  const copyToClipboard = async (text: string, type: 'link' | 'text' | 'alarm') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(type);
    window.setTimeout(() => setCopied(null), 2200);
  };

  const handleDownloadIcs = () => {
    if (!calendarParams) return;
    downloadMeetingIcs(calendarParams);
  };

  return (
    <div className="space-y-4">
      {/* Summary Card */}
      <section className={`hub-card space-y-4 p-5 sm:p-6 ${isValidated ? 'border-fg-strong/40' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={
              isValidated
                ? 'hub-chip-solid inline-flex items-center gap-1'
                : 'hub-chip-blue inline-flex items-center gap-1'
            }
          >
            <CalendarCheck2 className="h-3 w-3" />
            {isValidated ? 'Créneau validé' : targetSlot ? 'Recommandation #1' : 'En attente de votes'}
          </span>
          <span className="hub-chip-solid font-mono">{meeting.code}</span>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-fg-strong sm:text-2xl">
            {meeting.title}
          </h2>
          {targetSlot ? (
            <p className="text-base font-medium text-fg-strong">
              {formatDayHeader(targetSlot.dayIndex, meeting.type, meeting.weekStart, false)} ·{' '}
              <span className="font-mono">
                {formatHourRange(targetSlot.startHour, targetSlot.durationHours)}
              </span>
            </p>
          ) : (
            <p className="text-sm text-fg-muted">
              Partagez le lien de la salle pour recueillir les disponibilités du groupe.
            </p>
          )}
          <p className="font-mono text-xs text-fg-muted tabular-nums">
            {targetSlot
              ? `${availableCount}/${totalParticipants} participants disponibles`
              : `${totalParticipants} participant${totalParticipants > 1 ? 's' : ''} enregistré${totalParticipants > 1 ? 's' : ''}`}
          </p>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 gap-2.5 border-t border-line pt-4 sm:grid-cols-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hub-btn-blue px-5 py-2.5 text-sm"
          >
            <MessageSquare className="h-4 w-4" />
            Partager sur WhatsApp
          </a>

          {googleCalendarUrl && (
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-btn-secondary px-5 py-2.5 text-sm"
            >
              <CalendarPlus className="h-4 w-4" />
              Ajouter à Google Agenda
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}

          {targetSlot && (
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="hub-btn-secondary px-5 py-2.5 text-sm"
            >
              <CalendarPlus className="h-4 w-4" />
              Télécharger .ics (avec rappels)
            </button>
          )}

          <button
            type="button"
            onClick={() => copyToClipboard(shareUrl, 'link')}
            className="hub-btn-secondary px-5 py-2.5 text-sm"
          >
            {copied === 'link' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copied === 'link' ? 'Copié !' : 'Copier le lien'}
          </button>

          <button
            type="button"
            onClick={() => copyToClipboard(recapText, 'text')}
            className="hub-btn-secondary px-5 py-2.5 text-sm sm:col-span-2"
          >
            {copied === 'text' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied === 'text' ? 'Copié !' : 'Copier le texte récap'}
          </button>
        </div>

        {/* Honest alarm reminder tip */}
        {alarmTime30 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-deep px-3.5 py-2.5 text-[11px] leading-relaxed text-fg-muted">
            <p className="min-w-0 flex-1">
              Pour un réveil sonore fort, pensez à activer une alarme dans l’application Horloge de
              votre téléphone (ex. 30 min avant :{' '}
              <span className="font-mono font-semibold text-fg-strong">{alarmTime30}</span>) — un
              navigateur web ne peut pas régler l’horloge du téléphone automatiquement.
            </p>
            <button
              type="button"
              onClick={() => copyToClipboard(alarmTime30, 'alarm')}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[10px] font-medium text-fg-strong transition-colors hover:border-line-strong"
            >
              {copied === 'alarm' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied === 'alarm' ? 'Copiée' : 'Copier l’heure'}
            </button>
          </div>
        )}
      </section>

      {/* Discreet WhatsApp Preview */}
      <section className="hub-card space-y-2 p-4 sm:p-5">
        <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
          Aperçu du message WhatsApp
        </p>
        <pre className="whitespace-pre-wrap break-words rounded-xl border border-line bg-surface-deep p-3.5 font-sans text-xs leading-relaxed text-fg">
          {recapText}
        </pre>
      </section>

      {/* Back Navigation */}
      <div className="flex justify-start border-t border-line pt-4">
        <button type="button" onClick={onBackToResults} className="hub-btn-secondary px-5 py-2.5 text-sm">
          <ArrowLeft className="h-4 w-4" />
          Retour aux résultats
        </button>
      </div>
    </div>
  );
};
