import React from 'react';
import { ArrowRight, ChevronDown, ScanLine, X } from 'lucide-react';
import { Meeting } from '../../types';
import { SyncCalendarGrid } from './SyncCalendarGrid';
import { CALENDAR_DAYS_LOWER, DetectedBusySlot, formatCompactHour } from './types';

interface SyncStepPersonalProps {
  meeting: Meeting;
  isSignedIn: boolean;
  participantName: string;
  participantAffiliation: string;
  selectedSlots: Set<string>;
  saving: boolean;
  saveError: string | null;
  saveMessage: string | null;
  aiDetectedSlots: DetectedBusySlot[] | null;
  onNameChange: (v: string) => void;
  onAffiliationChange: (v: string) => void;
  onPointerDownCell: (dayIndex: number, hour: number) => void;
  onPointerEnterCell: (dayIndex: number, hour: number) => void;
  onOpenImportModal: () => void;
  onRestrictDaytime: () => void;
  onResetAi: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const SyncStepPersonal: React.FC<SyncStepPersonalProps> = ({
  meeting,
  isSignedIn,
  participantName,
  participantAffiliation,
  selectedSlots,
  saving,
  saveError,
  saveMessage,
  aiDetectedSlots,
  onNameChange,
  onAffiliationChange,
  onPointerDownCell,
  onPointerEnterCell,
  onOpenImportModal,
  onRestrictDaytime,
  onResetAi,
  onSubmit,
}) => {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="hub-card space-y-4 p-4 sm:p-6">
        {/* Compact Identity Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
              Prénom / Pseudo *
            </label>
            <input
              type="text"
              required
              maxLength={50}
              value={participantName}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Ex. David"
              className="hub-input py-2.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
              Filière / Université / Club (optionnel)
            </label>
            <input
              type="text"
              maxLength={80}
              value={participantAffiliation}
              onChange={(e) => onAffiliationChange(e.target.value)}
              placeholder="Ex. GE2 — U-AUBEN / CGE"
              className="hub-input py-2.5 text-sm"
            />
          </div>
        </div>

        {/* Instruction + Lightweight Action Bar */}
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-fg-muted sm:text-sm">
            Cochez en bleu les heures où vous êtes <strong className="font-semibold text-fg-strong">LIBRE</strong>{' '}
            — ou scannez une photo de vos cours (IA) pour remplir automatiquement.
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
              {selectedSlots.size} h libre{selectedSlots.size > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="hub-btn-secondary px-4 py-2 text-xs"
            >
              <ScanLine className="h-3.5 w-3.5" />
              Scanner mes cours (IA)
            </button>
          </div>
        </div>

        {/* Post-scan discreet banner (neutral fill + thin orange border + orange text) */}
        {aiDetectedSlots && aiDetectedSlots.length > 0 && (
          <div className="space-y-2 rounded-xl border border-brand-orange/60 bg-surface-deep px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-brand-orange">
                {aiDetectedSlots.length} cours détecté{aiDetectedSlots.length > 1 ? 's' : ''} — vos
                heures libres ont été cochées en bleu. Vérifiez puis enregistrez.
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRestrictDaytime}
                  className="hub-chip cursor-pointer text-[10px] hover:border-line-strong hover:text-fg-strong"
                >
                  Limiter à 08h–20h
                </button>
                <button
                  type="button"
                  onClick={onResetAi}
                  className="rounded-full p-1 text-fg-subtle hover:text-fg-strong"
                  aria-label="Masquer le résumé IA"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] text-fg-muted">
                <span>Voir le détail des {aiDetectedSlots.length} cours</span>
                <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-line pt-2 text-xs">
                {aiDetectedSlots.map((slot, idx) => (
                  <li
                    key={`${slot.dayIndex}-${slot.startHour}-${idx}`}
                    className="flex items-center justify-between gap-2 text-fg-muted"
                  >
                    <span className="truncate">{slot.label}</span>
                    <span className="shrink-0 font-mono text-[10px] text-fg-subtle tabular-nums">
                      {CALENDAR_DAYS_LOWER[slot.dayIndex]} {formatCompactHour(slot.startHour)}–
                      {formatCompactHour(slot.endHour)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}

        {/* Single Full-Width Interactive Google Agenda Grid */}
        <SyncCalendarGrid
          mode="personal"
          meeting={meeting}
          selectedSlots={selectedSlots}
          onPointerDownCell={onPointerDownCell}
          onPointerEnterCell={onPointerEnterCell}
        />

        {saveError && (
          <p className="rounded-xl border border-brand-orange/60 bg-surface-deep px-4 py-2.5 text-xs text-brand-orange">
            {saveError}
          </p>
        )}
        {saveMessage && !saveError && (
          <p className="rounded-xl border border-line bg-surface-deep px-4 py-2.5 text-xs text-fg-muted">
            {saveMessage}
          </p>
        )}

        {/* Footer CTA */}
        <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[11px] text-fg-subtle">
            {isSignedIn
              ? 'Enregistré avec votre compte.'
              : 'Mode invité : modifiable depuis ce navigateur.'}
          </p>
          <button type="submit" disabled={saving} className="hub-btn-blue px-6 py-2.5 text-sm">
            {saving ? 'Enregistrement…' : 'Enregistrer et voir le groupe'}
            {!saving && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </form>
  );
};
