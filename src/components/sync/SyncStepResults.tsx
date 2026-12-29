import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck2, Check, Trash2 } from 'lucide-react';
import {
  CommonSlotCandidate,
  Meeting,
  MeetingParticipant,
  MeetingValidatedSlot,
} from '../../types';
import { formatDayHeader, formatHourRange } from '../../services/sync';
import { SyncCalendarGrid } from './SyncCalendarGrid';
import { SyncPlanningView } from './SyncPlanningView';
import { MODE_LABELS, MergedBlock } from './types';

interface SyncStepResultsProps {
  meeting: Meeting;
  participants: MeetingParticipant[];
  currentParticipantId: string | null;
  currentUserUid: string | null;
  canManageRoom: boolean;
  topSlots: CommonSlotCandidate[];
  heatmapCounts: Map<string, number>;
  maxCommonCount: number;
  planningByDay: { dayIndex: number; blocks: MergedBlock[] }[];
  inspectedCell: { dayIndex: number; hour: number } | null;
  inspectedDetails: {
    dayLabel: string;
    hourLabel: string;
    availableNames: string[];
    unavailableNames: string[];
  } | null;
  onInspectCell: (cell: { dayIndex: number; hour: number }) => void;
  onValidateSlot: (slot: MeetingValidatedSlot | null) => void;
  onDeleteParticipant: (pid: string) => void;
  onEditPersonal: () => void;
  onGoToShare: () => void;
}

export const SyncStepResults: React.FC<SyncStepResultsProps> = ({
  meeting,
  participants,
  currentParticipantId,
  currentUserUid,
  canManageRoom,
  topSlots,
  heatmapCounts,
  maxCommonCount,
  planningByDay,
  inspectedCell,
  inspectedDetails,
  onInspectCell,
  onValidateSlot,
  onDeleteParticipant,
  onEditPersonal,
  onGoToShare,
}) => {
  // Default: Planning on mobile (< md), Semaine on desktop (>= md)
  const [commonView, setCommonView] = useState<'week' | 'planning'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'planning' : 'week'
  );

  return (
    <div className="space-y-5">
      {/* Top 3 Common Slots (Single Desktop Row) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-fg-strong">
              Top 3 des créneaux communs
            </h2>
            <p className="text-xs text-fg-muted">
              Fenêtres continues de {meeting.durationHours}h calculées en temps réel.
            </p>
          </div>
        </div>

        {topSlots.length === 0 ? (
          <div className="hub-card p-6 text-sm text-fg-muted">
            Aucune disponibilité enregistrée pour le moment. Cliquez sur « Modifier mes dispos »
            pour ajouter les vôtres.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {topSlots.map((slot, idx) => {
              const isThisValidated =
                meeting.validatedSlot?.dayIndex === slot.dayIndex &&
                meeting.validatedSlot?.startHour === slot.startHour &&
                meeting.validatedSlot?.durationHours === slot.durationHours;
              return (
                <div
                  key={`${slot.dayIndex}-${slot.startHour}`}
                  className={`spotlight hub-card flex flex-col justify-between gap-3 p-4 ${
                    isThisValidated ? 'border-fg-strong/40' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={
                          isThisValidated
                            ? 'hub-chip-solid font-mono'
                            : idx === 0
                              ? 'hub-chip-blue font-mono'
                              : 'hub-chip font-mono'
                        }
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-xs text-fg-muted tabular-nums">
                        {slot.availableCount}/{slot.totalParticipants} · {slot.ratio} %
                      </span>
                    </div>
                    <div>
                      <p className="font-display text-base font-extrabold tracking-tight text-fg-strong">
                        {formatDayHeader(slot.dayIndex, meeting.type, meeting.weekStart, false)}
                      </p>
                      <p className="font-mono text-xs text-fg-muted">
                        {formatHourRange(slot.startHour, slot.durationHours)}
                      </p>
                    </div>
                    <p className="text-[11px] leading-relaxed text-fg-subtle">
                      {slot.unavailableNames.length > 0
                        ? `Indispo : ${slot.unavailableNames.join(', ')}`
                        : 'Tout le monde est disponible.'}
                    </p>
                  </div>

                  {canManageRoom && (
                    <button
                      type="button"
                      onClick={() =>
                        onValidateSlot(
                          isThisValidated
                            ? null
                            : {
                                dayIndex: slot.dayIndex,
                                startHour: slot.startHour,
                                durationHours: slot.durationHours,
                              }
                        )
                      }
                      className={
                        isThisValidated
                          ? 'inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#141416] py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black'
                          : 'hub-btn-blue w-full py-2 text-xs'
                      }
                    >
                      {isThisValidated ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Validé
                        </>
                      ) : (
                        <>
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          Valider ce créneau
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Common View (Planning | Semaine) */}
      <section className="hub-card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-line bg-surface-deep p-0.5">
            <button
              type="button"
              onClick={() => setCommonView('planning')}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                commonView === 'planning'
                  ? 'bg-fg-strong text-ink'
                  : 'text-fg-muted hover:text-fg-strong'
              }`}
            >
              Planning
            </button>
            <button
              type="button"
              onClick={() => setCommonView('week')}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                commonView === 'week'
                  ? 'bg-fg-strong text-ink'
                  : 'text-fg-muted hover:text-fg-strong'
              }`}
            >
              Semaine
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 font-mono text-[10px] text-fg-subtle">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-[2px] bg-[#E7E3DC] dark:bg-[#242428]" />
              Partiel
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-[2px] bg-brand-blue" />
              Meilleur
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-[2px] bg-[#141416] dark:bg-white" />
              Validé
            </span>
          </div>
        </div>

        {commonView === 'week' ? (
          <SyncCalendarGrid
            mode="common"
            meeting={meeting}
            heatmapCounts={heatmapCounts}
            maxCommonCount={maxCommonCount}
            totalParticipants={participants.length}
            inspectedCell={inspectedCell}
            onInspectCell={onInspectCell}
          />
        ) : (
          <SyncPlanningView
            meeting={meeting}
            planningByDay={planningByDay}
            totalParticipants={participants.length}
            canManageRoom={canManageRoom}
            onInspectCell={onInspectCell}
            onValidateSlot={onValidateSlot}
          />
        )}

        {inspectedDetails ? (
          <div className="rounded-lg border border-line bg-surface-deep px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-medium text-fg-strong">
                {inspectedDetails.dayLabel} · {inspectedDetails.hourLabel}
              </span>
              <span className="font-mono text-fg-subtle tabular-nums">
                {inspectedDetails.availableNames.length}/{participants.length} libres
              </span>
            </div>
            <p className="mt-1 text-fg-muted">
              {inspectedDetails.availableNames.length > 0
                ? `Libres : ${inspectedDetails.availableNames.join(', ')}`
                : 'Personne de libre sur ce créneau.'}
              {inspectedDetails.unavailableNames.length > 0
                ? ` · Indispo : ${inspectedDetails.unavailableNames.join(', ')}`
                : ''}
            </p>
          </div>
        ) : (
          <p className="font-mono text-[10px] text-fg-subtle">
            Survolez ou cliquez un créneau pour voir qui est disponible.
          </p>
        )}
      </section>

      {/* Compact Participants List */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-bold text-fg-strong">
          Participants ({participants.length})
        </h3>
        {participants.length === 0 ? (
          <div className="hub-card p-5 text-sm text-fg-muted">
            Aucun participant enregistré pour l’instant.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const canDeleteParticipant = Boolean(
                canManageRoom || (currentUserUid && p.id === currentUserUid)
              );
              return (
                <div key={p.id} className="hub-card flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-semibold text-fg-strong">
                      {p.name}
                      {p.id === currentParticipantId && (
                        <span className="ml-2 font-mono text-[10px] text-fg-subtle">(vous)</span>
                      )}
                    </p>
                    {p.affiliation && (
                      <p className="truncate text-xs text-fg-muted">{p.affiliation}</p>
                    )}
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className={p.mode === 'ai' ? 'hub-chip-blue' : 'hub-chip'}>
                        {MODE_LABELS[p.mode] ?? 'Manuel'}
                      </span>
                      <span className="font-mono text-[10px] text-fg-subtle">
                        {p.freeSlots?.length ?? 0} h
                      </span>
                    </div>
                  </div>
                  {canDeleteParticipant && (
                    <button
                      type="button"
                      onClick={() => onDeleteParticipant(p.id)}
                      className="rounded-full p-1.5 text-fg-subtle transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Supprimer ce participant"
                      aria-label={`Supprimer ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Step Navigation */}
      <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={onEditPersonal} className="hub-btn-secondary px-5 py-2.5 text-sm">
          <ArrowLeft className="h-4 w-4" />
          Modifier mes dispos
        </button>
        <button type="button" onClick={onGoToShare} className="hub-btn-blue px-6 py-2.5 text-sm">
          Valider &amp; Partager
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
