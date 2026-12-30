import React from 'react';
import { Meeting, MeetingValidatedSlot } from '../../types';
import { getColumnDayShortLower } from '../../services/sync';
import { MergedBlock, formatAgendaHour, getDayNumberLabel } from './types';

interface SyncPlanningViewProps {
  meeting: Meeting;
  planningByDay: { dayIndex: number; blocks: MergedBlock[] }[];
  totalParticipants: number;
  canManageRoom: boolean;
  onInspectCell: (cell: { dayIndex: number; hour: number }) => void;
  onValidateSlot: (slot: MeetingValidatedSlot | null) => void;
}

export const SyncPlanningView: React.FC<SyncPlanningViewProps> = ({
  meeting,
  planningByDay,
  totalParticipants,
  canManageRoom,
  onInspectCell,
  onValidateSlot,
}) => {
  return (
    <div className="max-h-[460px] divide-y divide-line overflow-y-auto rounded-xl border border-black/[0.08] bg-white dark:border-white/[0.07] dark:bg-[#101012]">
      {planningByDay.length === 0 ? (
        <p className="p-8 text-center text-xs text-fg-muted">
          Aucune disponibilité commune enregistrée pour le moment.
        </p>
      ) : (
        planningByDay.map(({ dayIndex, blocks }) => (
          <div key={dayIndex} className="flex gap-3 p-3">
            <div className="flex w-11 shrink-0 flex-col items-center pt-0.5">
              <span className="text-[11px] leading-none text-[#52525B]/80 dark:text-[#A1A1AA]/75">
                {getColumnDayShortLower(dayIndex, meeting.type, meeting.weekStart)}
              </span>
              <span className="mt-1 text-base font-semibold leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                {getDayNumberLabel(dayIndex, meeting.type, meeting.weekStart)}
              </span>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              {blocks.map((block) => {
                const barClass =
                  block.kind === 'validated'
                    ? 'bg-[#141416] text-white font-semibold dark:bg-white dark:text-black'
                    : block.kind === 'best'
                      ? 'bg-brand-blue text-white font-semibold'
                      : 'bg-[#E7E3DC] text-[#27272A] dark:bg-[#242428] dark:text-[#E4E4E7]';
                const dur = block.endHour - block.startHour;
                const canValidateHere =
                  canManageRoom && dur >= meeting.durationHours && Number.isInteger(block.startHour);
                return (
                  <button
                    key={`${dayIndex}-${block.startHour}-${block.kind}`}
                    type="button"
                    onClick={() => {
                      onInspectCell({ dayIndex, hour: block.startHour });
                      if (canValidateHere) {
                        onValidateSlot(
                          block.kind === 'validated'
                            ? null
                            : {
                                dayIndex,
                                startHour: block.startHour,
                                durationHours: meeting.durationHours,
                              }
                        );
                      }
                    }}
                    className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-xs transition-opacity hover:opacity-90 ${barClass}`}
                  >
                    <span className="truncate font-mono tabular-nums">
                      {formatAgendaHour(block.startHour)}–{formatAgendaHour(block.endHour)} ·{' '}
                      {block.count}/{totalParticipants} libre{block.count > 1 ? 's' : ''}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] uppercase opacity-90">
                      {block.kind === 'validated'
                        ? 'Validé'
                        : block.kind === 'best'
                          ? 'Meilleur'
                          : canValidateHere
                            ? 'Valider'
                            : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
