import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Edit3, ScanLine, X } from 'lucide-react';
import { Meeting } from '../../types';
import {
  SYNC_EARLY_START_HOUR,
  SYNC_EXTENDED_END_HOUR,
  SYNC_START_HOUR,
  formatDurationLabel,
  formatHalfHour,
  getColumnDayShort,
  getSlotKey,
} from '../../services/sync';
import { SyncCalendarGrid } from './SyncCalendarGrid';
import { DetectedBusySlot, formatCompactHour, getDayNumberLabel } from './types';

interface SyncStepPersonalProps {
  meeting: Meeting;
  isSignedIn: boolean;
  hasSavedRecord: boolean;
  participantName: string;
  participantAffiliation: string;
  selectedSlots: Set<string>;
  saving: boolean;
  saveError: string | null;
  saveMessage: string | null;
  aiDetectedSlots: DetectedBusySlot[] | null;
  onNameChange: (v: string) => void;
  onAffiliationChange: (v: string) => void;
  onPointerDownCell: (dayIndex: number, hour: number, pointerType: string) => void;
  onPointerEnterCell: (dayIndex: number, hour: number, pointerType: string) => void;
  onTapCell: (dayIndex: number, hour: number) => void;
  onApplyRangeShortcut: (dayIndex: number | 'all', preset: 'morning' | 'afternoon' | 'evening' | 'clear') => void;
  onOpenImportModal: () => void;
  onRestrictDaytime: () => void;
  onResetAi: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const SyncStepPersonal: React.FC<SyncStepPersonalProps> = ({
  meeting,
  isSignedIn,
  hasSavedRecord,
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
  onTapCell,
  onApplyRangeShortcut,
  onOpenImportModal,
  onRestrictDaytime,
  onResetAi,
  onSubmit,
}) => {
  const [editingIdentity, setEditingIdentity] = useState(() => participantName.trim().length < 2);
  const [mobileDay, setMobileDay] = useState(0);
  const [showEarly, setShowEarly] = useState(false);
  const [showEvening, setShowEvening] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const visibleHalfHours = useMemo(() => {
    const start = showEarly ? SYNC_EARLY_START_HOUR : SYNC_START_HOUR;
    const end = showEvening ? SYNC_EXTENDED_END_HOUR : 19; // exclusive => 18:30 default
    const arr: number[] = [];
    for (let h = start; h < end; h += 0.5) arr.push(h);
    return arr;
  }, [showEarly, showEvening]);

  const freeHoursTotal = selectedSlots.size * 0.5;
  const identityFilled = participantName.trim().length >= 2;
  const showCompactIdentity = identityFilled && !editingIdentity;

  const mobileDayCounts = useMemo(() => {
    return Array.from({ length: 7 }, (_, d) => {
      let c = 0;
      for (const key of selectedSlots) {
        if (key.startsWith(`${d}-`)) c++;
      }
      return c * 0.5;
    });
  }, [selectedSlots]);

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="hub-card space-y-3 p-3.5 sm:p-5">
        {/* Compact Identity Row (1-line summary when filled) */}
        {showCompactIdentity ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-deep/60 px-3.5 py-2">
            <p className="truncate text-xs font-medium text-fg-strong sm:text-sm">
              {participantName.trim()}
              {participantAffiliation.trim() ? (
                <span className="font-normal text-fg-muted"> · {participantAffiliation.trim()}</span>
              ) : null}
            </p>
            <button
              type="button"
              onClick={() => setEditingIdentity(true)}
              className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-fg-subtle transition-colors hover:text-fg-strong"
            >
              <Edit3 className="h-3 w-3" />
              Modifier
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                className="hub-input h-9 py-1.5 text-sm"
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
                placeholder="Ex. GE2 — Club Électronique"
                className="hub-input h-9 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        {/* Instruction + Action Bar */}
        <div className="flex flex-col gap-2.5 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-fg-muted">
            Touchez les heures où vous êtes <strong className="font-semibold text-fg-strong">LIBRE</strong>{' '}
            — ou importez une photo de votre emploi du temps.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 font-mono text-[11px] text-fg-subtle tabular-nums">
              <span>{formatDurationLabel(freeHoursTotal)} libre{freeHoursTotal > 1 ? 's' : ''}</span>
              {hasSavedRecord && (
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-deep px-2 py-0.5 text-[10px] text-fg-muted">
                  <Check className="h-2.5 w-2.5" />
                  Enregistré
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="hub-btn-secondary px-3.5 py-1.5 text-xs"
            >
              <ScanLine className="h-3.5 w-3.5" />
              Scanner mon emploi du temps
            </button>
          </div>
        </div>

        {/* Post-scan discreet banner */}
        {aiDetectedSlots && aiDetectedSlots.length > 0 && (
          <div className="space-y-2 rounded-xl border border-line-strong bg-surface-deep px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-fg-strong">
                {aiDetectedSlots.length} cours détecté{aiDetectedSlots.length > 1 ? 's' : ''} — vos
                plages libres ont été cochées en bleu. Vérifiez puis enregistrez.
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
                  aria-label="Masquer le résumé"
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
              <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto border-t border-line pt-2 text-xs">
                {aiDetectedSlots.map((slot, idx) => (
                  <li
                    key={`${slot.dayIndex}-${slot.startHour}-${idx}`}
                    className="flex items-center justify-between gap-2 text-fg-muted"
                  >
                    <span className="truncate">{slot.label}</span>
                    <span className="shrink-0 font-mono text-[10px] text-fg-subtle tabular-nums">
                      {getColumnDayShort(slot.dayIndex, meeting.type, meeting.weekStart)}{' '}
                      {formatCompactHour(slot.startHour)}–{formatCompactHour(slot.endHour)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}

        {/* Quick range shortcuts + Early/Evening toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onApplyRangeShortcut(mobileDay, 'morning')}
              className="rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:hidden"
            >
              Matin (07h–12h30)
            </button>
            <button
              type="button"
              onClick={() => onApplyRangeShortcut(mobileDay, 'afternoon')}
              className="rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:hidden"
            >
              Après-midi (13h–18h30)
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEvening(true);
                onApplyRangeShortcut(mobileDay, 'evening');
              }}
              className="rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:hidden"
            >
              Soir (19h–22h30)
            </button>
            <button
              type="button"
              onClick={() => onApplyRangeShortcut(mobileDay, 'clear')}
              className="rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:hidden"
            >
              Effacer
            </button>

            {/* Desktop shortcuts (apply to whole week with quick confirm for clear) */}
            <button
              type="button"
              onClick={() => onApplyRangeShortcut('all', 'morning')}
              className="hidden rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:inline-flex"
            >
              Matin (07h–12h30)
            </button>
            <button
              type="button"
              onClick={() => onApplyRangeShortcut('all', 'afternoon')}
              className="hidden rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:inline-flex"
            >
              Après-midi (13h–18h30)
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEvening(true);
                onApplyRangeShortcut('all', 'evening');
              }}
              className="hidden rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:inline-flex"
            >
              Soir (19h–22h30)
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedSlots.size === 0 || window.confirm('Effacer toutes vos disponibilités ?')) {
                  onApplyRangeShortcut('all', 'clear');
                }
              }}
              className="hidden rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[10px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong sm:inline-flex"
            >
              Effacer
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowEarly((v) => !v)}
              className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                showEarly
                  ? 'border-fg-strong bg-fg-strong text-ink'
                  : 'border-line text-fg-subtle hover:text-fg-strong'
              }`}
            >
              {showEarly ? '− Tôt' : '+ Tôt (06h–07h)'}
            </button>
            <button
              type="button"
              onClick={() => setShowEvening((v) => !v)}
              className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                showEvening
                  ? 'border-fg-strong bg-fg-strong text-ink'
                  : 'border-line text-fg-subtle hover:text-fg-strong'
              }`}
            >
              {showEvening ? '− Soirée' : '+ Soirée (19h–22h30)'}
            </button>
          </div>
        </div>

        {/* Dedicated Mobile Single-Day View (< sm) */}
        <div className="space-y-2.5 sm:hidden" style={{ touchAction: 'pan-x pan-y' }}>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }, (_, d) => {
              const active = d === mobileDay;
              const hoursCount = mobileDayCounts[d];
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMobileDay(d)}
                  className={`flex flex-col items-center rounded-xl border py-1.5 transition-colors ${
                    active
                      ? 'border-brand-blue bg-brand-blue text-white'
                      : 'border-line bg-surface-deep text-fg-muted'
                  }`}
                >
                  <span className="text-[10px] font-medium leading-none">
                    {getColumnDayShort(d, meeting.type, meeting.weekStart)}
                  </span>
                  <span className="mt-1 text-xs font-semibold leading-none tabular-nums">
                    {getDayNumberLabel(d, meeting.type, meeting.weekStart)}
                  </span>
                  <span
                    className={`mt-1 h-1 w-1 rounded-full ${
                      hoursCount > 0 ? (active ? 'bg-white' : 'bg-brand-blue') : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {visibleHalfHours.map((half) => {
              const active = selectedSlots.has(getSlotKey(mobileDay, half));
              return (
                <button
                  key={half}
                  type="button"
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    touchStartRef.current = { x: t.clientX, y: t.clientY };
                  }}
                  onClick={(e) => {
                    // Only toggle if not a scroll gesture
                    touchStartRef.current = null;
                    e.preventDefault();
                    onTapCell(mobileDay, half);
                  }}
                  className={`flex h-10 items-center justify-between rounded-xl border px-3 font-mono text-xs tabular-nums transition-colors ${
                    active
                      ? 'border-brand-blue bg-brand-blue font-semibold text-white'
                      : 'border-line bg-surface text-fg-muted'
                  }`}
                >
                  <span>
                    {formatHalfHour(half)}–{formatHalfHour(half + 0.5)}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop Compact 7-Day Grid (>= sm) */}
        <div className="hidden sm:block">
          <SyncCalendarGrid
            mode="personal"
            meeting={meeting}
            visibleHalfHours={visibleHalfHours}
            selectedSlots={selectedSlots}
            onPointerDownCell={onPointerDownCell}
            onPointerEnterCell={onPointerEnterCell}
            onTapCell={onTapCell}
          />
        </div>

        {saveError && (
          <p className="rounded-xl border border-line-strong bg-surface-deep px-4 py-2 text-xs text-danger">
            {saveError}
          </p>
        )}
        {saveMessage && !saveError && (
          <p className="rounded-xl border border-line bg-surface-deep px-4 py-2 text-xs text-fg-muted">
            {saveMessage}
          </p>
        )}

        {/* Footer CTA */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[11px] text-fg-subtle">
            {isSignedIn
              ? 'Enregistré avec votre compte.'
              : 'Mode invité : modifiable depuis ce navigateur.'}
          </p>
          <button type="submit" disabled={saving} className="hub-btn-blue px-5 py-2 text-sm">
            {saving ? 'Enregistrement…' : 'Enregistrer et voir le groupe'}
            {!saving && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </form>
  );
};
