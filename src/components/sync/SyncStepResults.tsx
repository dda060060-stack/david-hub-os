import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  Check,
  ChevronDown,
  Info,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import {
  CommonSlotCandidate,
  Meeting,
  MeetingParticipant,
  MeetingValidatedSlot,
} from '../../types';
import {
  SYNC_EARLY_START_HOUR,
  SYNC_EXTENDED_END_HOUR,
  SYNC_START_HOUR,
  buildWhatsappTiebreakRecap,
  computeTopCommonSlots,
  formatDayHeader,
  formatDurationLabel,
  formatHourRange,
} from '../../services/sync';
import { SyncCalendarGrid } from './SyncCalendarGrid';
import { SyncPlanningView } from './SyncPlanningView';
import { MODE_LABELS, MergedBlock } from './types';
import { addMeetingSlotToPersonalPlanning } from './personalPlannerStorage';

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
  const [commonView, setCommonView] = useState<'week' | 'planning'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'planning' : 'week'
  );
  const [showAlgoInfo, setShowAlgoInfo] = useState(false);
  const [showEvening, setShowEvening] = useState(false);
  const [previewDuration, setPreviewDuration] = useState<number | null>(null);
  const [plannerAddedNotice, setPlannerAddedNotice] = useState<string | null>(null);

  const effectiveDuration = previewDuration ?? meeting.durationHours;
  const displayedTopSlots = useMemo(() => {
    if (previewDuration === null) return topSlots;
    return computeTopCommonSlots(
      participants,
      previewDuration,
      SYNC_EARLY_START_HOUR,
      SYNC_EXTENDED_END_HOUR,
      3
    );
  }, [previewDuration, topSlots, participants]);

  const visibleHalfHours = useMemo(() => {
    const end = showEvening ? SYNC_EXTENDED_END_HOUR : 19;
    const arr: number[] = [];
    for (let h = SYNC_START_HOUR; h < end; h += 0.5) arr.push(h);
    return arr;
  }, [showEvening]);

  const hasUnanimity =
    displayedTopSlots.length > 0 && displayedTopSlots[0].ratio === 100;

  const tiebreakUrl = `https://wa.me/?text=${encodeURIComponent(
    buildWhatsappTiebreakRecap(meeting, displayedTopSlots)
  )}`;

  const canShortenBy30 = meeting.durationHours - 0.5 >= 0.5;
  const canShortenBy60 = meeting.durationHours - 1 >= 0.5;

  return (
    <div className="space-y-4">
      {/* Collapsible transparent algorithm explanation */}
      <div className="rounded-xl border border-line bg-surface">
        <button
          type="button"
          onClick={() => setShowAlgoInfo((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-fg-muted transition-colors hover:text-fg-strong"
          aria-expanded={showAlgoInfo}
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
            Comment l’heure commune est choisie ?
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              showAlgoInfo ? 'rotate-180' : ''
            }`}
          />
        </button>
        {showAlgoInfo && (
          <div className="space-y-1.5 border-t border-line px-3.5 py-3 text-xs leading-relaxed text-fg-muted">
            <p>
              <strong className="font-semibold text-fg-strong">1. Unanimité d’abord :</strong> si
              tout le monde est libre ensemble sur la durée demandée, ce créneau est choisi en
              priorité.
            </p>
            <p>
              <strong className="font-semibold text-fg-strong">2. Sinon, meilleure majorité :</strong>{' '}
              le système sélectionne le créneau réunissant le plus de participants possibles et
              affiche qui est libre et qui manque.
            </p>
            <p>
              <strong className="font-semibold text-fg-strong">3. En cas d’égalité :</strong> il
              privilégie la plage continue la plus longue, en journée (08h–19h), puis la plus proche.
            </p>
          </div>
        )}
      </div>

      {/* Top 3 Common Slots (Compact single desktop row) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-fg-strong sm:text-lg">
              Top 3 des créneaux communs
            </h2>
            <p className="text-[11px] text-fg-muted">
              Fenêtres continues de{' '}
              <span className="font-mono text-fg-strong">
                {formatDurationLabel(effectiveDuration)}
              </span>
              {previewDuration !== null && (
                <button
                  type="button"
                  onClick={() => setPreviewDuration(null)}
                  className="ml-2 underline underline-offset-2 hover:text-fg-strong"
                >
                  Revenir à {formatDurationLabel(meeting.durationHours)}
                </button>
              )}
            </p>
          </div>
        </div>

        {/* Neutral banner when no 100% unanimous slot exists */}
        {participants.length > 0 && displayedTopSlots.length > 0 && !hasUnanimity && (
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface-deep px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-fg-muted">
              Aucun créneau commun à 100 % pour cette durée — voici les 3 meilleures options à
              départager.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {canShortenBy30 && (
                <button
                  type="button"
                  onClick={() => setPreviewDuration(meeting.durationHours - 0.5)}
                  className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                    previewDuration === meeting.durationHours - 0.5
                      ? 'border-fg-strong bg-fg-strong text-ink'
                      : 'border-line text-fg-muted hover:border-line-strong hover:text-fg-strong'
                  }`}
                >
                  Tester −30 min
                </button>
              )}
              {canShortenBy60 && (
                <button
                  type="button"
                  onClick={() => setPreviewDuration(meeting.durationHours - 1)}
                  className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                    previewDuration === meeting.durationHours - 1
                      ? 'border-fg-strong bg-fg-strong text-ink'
                      : 'border-line text-fg-muted hover:border-line-strong hover:text-fg-strong'
                  }`}
                >
                  Tester −1 h
                </button>
              )}
              <a
                href={tiebreakUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-brand-blue px-3 py-1 text-[10px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                <MessageSquare className="h-3 w-3" />
                Relancer le groupe
              </a>
            </div>
          </div>
        )}

        {displayedTopSlots.length === 0 ? (
          <div className="hub-card p-5 text-sm text-fg-muted">
            Aucune disponibilité enregistrée pour le moment. Cliquez sur « Modifier mes dispos »
            pour ajouter les vôtres.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {displayedTopSlots.map((slot, idx) => {
              const isIntegerValidatable =
                Number.isInteger(slot.startHour) &&
                Number.isInteger(slot.durationHours) &&
                (slot.durationHours === 1 ||
                  slot.durationHours === 2 ||
                  slot.durationHours === 3);

              const isThisValidated =
                meeting.validatedSlot?.dayIndex === slot.dayIndex &&
                meeting.validatedSlot?.startHour === slot.startHour &&
                meeting.validatedSlot?.durationHours === slot.durationHours;

              return (
                <div
                  key={`${slot.dayIndex}-${slot.startHour}-${slot.durationHours}`}
                  className={`spotlight hub-card flex flex-col justify-between gap-2.5 p-3.5 ${
                    isThisValidated ? 'border-fg-strong/40' : ''
                  }`}
                >
                  <div className="space-y-1">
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
                      <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                        {slot.availableCount}/{slot.totalParticipants} · {slot.ratio} %
                      </span>
                    </div>
                    <div>
                      <p className="font-display text-sm font-extrabold tracking-tight text-fg-strong sm:text-base">
                        {formatDayHeader(slot.dayIndex, meeting.type, meeting.weekStart, false)}
                      </p>
                      <p className="font-mono text-xs text-fg-muted tabular-nums">
                        {formatHourRange(slot.startHour, slot.durationHours)}
                      </p>
                    </div>
                    <p className="text-[11px] leading-snug text-fg-muted">
                      <strong className="font-medium text-fg-strong">Libres :</strong>{' '}
                      {slot.availableNames.join(', ')}
                    </p>
                    {slot.unavailableNames.length > 0 && (
                      <p className="text-[11px] leading-snug text-fg-subtle">
                        <strong className="font-medium">Indispos :</strong>{' '}
                        {slot.unavailableNames.join(', ')}
                      </p>
                    )}
                  </div>

                  {previewDuration === null && isIntegerValidatable && (canManageRoom || isThisValidated) && (
                    <div className="flex flex-col gap-1.5">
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
                                    durationHours: slot.durationHours as 1 | 2 | 3,
                                  }
                            )
                          }
                          className={
                            isThisValidated
                              ? 'inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#141416] py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black'
                              : 'hub-btn-blue w-full py-1.5 text-xs'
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
                              Valider
                            </>
                          )}
                        </button>
                      )}
                      {isThisValidated && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = addMeetingSlotToPersonalPlanning(meeting, {
                              dayIndex: slot.dayIndex,
                              startHour: slot.startHour,
                              durationHours: slot.durationHours,
                            });
                            setPlannerAddedNotice(
                              res.alreadyExists
                                ? 'Déjà présent dans Mon Planning'
                                : 'Ajouté à Mon Planning'
                            );
                            window.setTimeout(() => setPlannerAddedNotice(null), 2400);
                          }}
                          className="hub-btn-secondary w-full py-1.5 text-xs"
                        >
                          + Mon Planning
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Common View (Planning | Semaine) */}
      <section className="hub-card space-y-2.5 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-line bg-surface-deep p-0.5">
              <button
                type="button"
                onClick={() => setCommonView('planning')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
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
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  commonView === 'week'
                    ? 'bg-fg-strong text-ink'
                    : 'text-fg-muted hover:text-fg-strong'
                }`}
              >
                Semaine
              </button>
            </div>

            {commonView === 'week' && (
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
            )}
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
            visibleHalfHours={visibleHalfHours}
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
                ? ` · Indispos : ${inspectedDetails.unavailableNames.join(', ')}`
                : ''}
            </p>
          </div>
        ) : (
          <p className="font-mono text-[10px] text-fg-subtle">
            Survolez ou cliquez un créneau pour voir qui est libre et indisponible.
          </p>
        )}
      </section>

      {/* Compact Participants List */}
      <section className="space-y-2.5">
        <h3 className="font-display text-base font-bold text-fg-strong">
          Participants ({participants.length})
        </h3>
        {participants.length === 0 ? (
          <div className="hub-card p-5 text-sm text-fg-muted">
            Aucun participant enregistré pour l’instant.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const canDeleteParticipant = Boolean(
                canManageRoom || (currentUserUid && p.id === currentUserUid)
              );
              const hoursFree = p.freeSlots
                ? p.freeSlots.reduce((sum, raw) => sum + (String(raw).includes('.') ? 0.5 : 1), 0)
                : 0;

              return (
                <div key={p.id} className="hub-card flex items-start justify-between gap-3 p-3">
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
                        {formatDurationLabel(hoursFree)}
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

      {plannerAddedNotice && (
        <div className="fixed bottom-6 left-1/2 z-[110] -translate-x-1/2 rounded-full border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-fg-strong shadow-lg animate-appear">
          {plannerAddedNotice}
        </div>
      )}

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
