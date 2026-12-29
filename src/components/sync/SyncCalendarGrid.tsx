import React from 'react';
import { SYNC_DAYS, SYNC_END_HOUR, SYNC_HOURS, SYNC_START_HOUR, getSlotKey } from '../../services/sync';
import { Meeting } from '../../types';
import {
  CALENDAR_DAYS_LOWER,
  CALENDAR_ROW_HEIGHT,
  formatAgendaHour,
  formatCompactHour,
  getDayNumberLabel,
  mergeCommonDayRuns,
  mergePersonalDayRuns,
} from './types';

interface BaseGridProps {
  meeting: Meeting;
}

interface PersonalGridProps extends BaseGridProps {
  mode: 'personal';
  selectedSlots: Set<string>;
  onPointerDownCell: (dayIndex: number, hour: number) => void;
  onPointerEnterCell: (dayIndex: number, hour: number) => void;
}

interface CommonGridProps extends BaseGridProps {
  mode: 'common';
  heatmapCounts: Map<string, number>;
  maxCommonCount: number;
  totalParticipants: number;
  inspectedCell: { dayIndex: number; hour: number } | null;
  onInspectCell: (cell: { dayIndex: number; hour: number }) => void;
}

export type SyncCalendarGridProps = PersonalGridProps | CommonGridProps;

export const SyncCalendarGrid: React.FC<SyncCalendarGridProps> = (props) => {
  const { meeting } = props;

  return (
    <div className="overflow-x-auto rounded-xl border border-black/[0.07] bg-white select-none dark:border-white/[0.06] dark:bg-[#101012]">
      <div className="min-w-[360px]">
        {/* Column Header (2 lines: day short + date number) */}
        <div
          className="grid border-b border-black/[0.07] dark:border-white/[0.06]"
          style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
        >
          <div />
          {CALENDAR_DAYS_LOWER.map((dayShort, d) => (
            <div
              key={d}
              className="flex flex-col items-center justify-center border-l border-black/[0.07] py-1.5 dark:border-white/[0.06]"
            >
              <span className="text-[11px] leading-none text-[#52525B]/75 dark:text-[#A1A1AA]/70">
                {dayShort}
              </span>
              <span className="mt-1 text-base font-medium leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                {getDayNumberLabel(d, meeting.type, meeting.weekStart)}
              </span>
            </div>
          ))}
        </div>

        {/* Body: Time Gutter + 7 Continuous Day Columns */}
        <div
          className="grid"
          style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
        >
          {/* Time Gutter */}
          <div
            className="relative"
            style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
          >
            {SYNC_HOURS.map((hour, i) => (
              <span
                key={hour}
                className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/65 tabular-nums dark:text-[#A1A1AA]/55"
                style={{
                  top: i === 0 ? 2 : i * CALENDAR_ROW_HEIGHT - 5,
                }}
              >
                {formatAgendaHour(hour)}
              </span>
            ))}
            <span
              className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/55 tabular-nums dark:text-[#A1A1AA]/45"
              style={{ top: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT - 10 }}
            >
              {formatAgendaHour(SYNC_END_HOUR)}
            </span>
          </div>

          {/* 7 Day Columns */}
          {SYNC_DAYS.map((dayName, d) => {
            if (props.mode === 'personal') {
              const runs = mergePersonalDayRuns(d, props.selectedSlots);
              return (
                <div
                  key={d}
                  className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                  style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
                >
                  {SYNC_HOURS.map((hour, i) => {
                    const active = props.selectedSlots.has(getSlotKey(d, hour));
                    return (
                      <button
                        key={hour}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          props.onPointerDownCell(d, hour);
                        }}
                        onPointerEnter={() => props.onPointerEnterCell(d, hour)}
                        aria-label={`${dayName} ${hour}h–${hour + 1}h ${active ? 'libre' : 'indisponible'}`}
                        aria-pressed={active}
                        style={{
                          top: i * CALENDAR_ROW_HEIGHT,
                          height: CALENDAR_ROW_HEIGHT,
                        }}
                        className="absolute inset-x-0 touch-none border-b border-black/[0.06] bg-transparent transition-colors hover:bg-black/[0.03] dark:border-white/[0.05] dark:hover:bg-white/[0.04]"
                      />
                    );
                  })}

                  {runs.map((block) => {
                    const top = (block.startHour - SYNC_START_HOUR) * CALENDAR_ROW_HEIGHT + 1;
                    const height = (block.endHour - block.startHour) * CALENDAR_ROW_HEIGHT - 2;
                    const dur = block.endHour - block.startHour;
                    return (
                      <div
                        key={`${block.startHour}-${block.endHour}`}
                        style={{ top, height }}
                        className="pointer-events-none absolute inset-x-[2px] flex items-start overflow-hidden rounded-md bg-brand-blue px-1.5 py-1 text-[10px] font-medium leading-none text-white/95"
                      >
                        {dur >= 2 && (
                          <span className="truncate font-mono tabular-nums">
                            {formatCompactHour(block.startHour)}–{formatCompactHour(block.endHour)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }

            const runs = mergeCommonDayRuns(
              d,
              props.heatmapCounts,
              props.maxCommonCount,
              meeting.validatedSlot
            );
            return (
              <div
                key={d}
                className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
              >
                {SYNC_HOURS.map((hour, i) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => props.onInspectCell({ dayIndex: d, hour })}
                    onMouseEnter={() => props.onInspectCell({ dayIndex: d, hour })}
                    aria-label={`${dayName} ${hour}h–${hour + 1}h`}
                    style={{
                      top: i * CALENDAR_ROW_HEIGHT,
                      height: CALENDAR_ROW_HEIGHT,
                    }}
                    className="absolute inset-x-0 border-b border-black/[0.06] bg-transparent dark:border-white/[0.05]"
                  />
                ))}

                {runs.map((block) => {
                  const top = (block.startHour - SYNC_START_HOUR) * CALENDAR_ROW_HEIGHT + 1;
                  const height = (block.endHour - block.startHour) * CALENDAR_ROW_HEIGHT - 2;
                  const isSelected =
                    props.inspectedCell?.dayIndex === d &&
                    props.inspectedCell.hour >= block.startHour &&
                    props.inspectedCell.hour < block.endHour;
                  const blockClass =
                    block.kind === 'validated'
                      ? 'border-[1.5px] border-brand-orange bg-white text-brand-orange font-semibold dark:bg-[#18181B]'
                      : block.kind === 'best'
                        ? 'bg-brand-blue text-white font-semibold'
                        : 'bg-[#E7E3DC] text-[#27272A] dark:bg-[#242428] dark:text-[#E4E4E7]';
                  return (
                    <button
                      key={`${block.startHour}-${block.endHour}-${block.kind}`}
                      type="button"
                      onClick={() => props.onInspectCell({ dayIndex: d, hour: block.startHour })}
                      onMouseEnter={() => props.onInspectCell({ dayIndex: d, hour: block.startHour })}
                      title={`${dayName} ${formatCompactHour(block.startHour)}–${formatCompactHour(block.endHour)} : ${block.count}/${props.totalParticipants} disponibles`}
                      style={{ top, height }}
                      className={`absolute inset-x-[2px] flex flex-col items-start justify-start overflow-hidden rounded-md px-1.5 py-1 text-left transition-opacity ${blockClass} ${
                        isSelected ? 'ring-1 ring-fg-strong/60' : 'hover:opacity-95'
                      }`}
                    >
                      <span className="font-mono text-[10px] leading-none tabular-nums">
                        {block.count}/{props.totalParticipants}
                      </span>
                      {block.endHour - block.startHour >= 2 && (
                        <span className="mt-1 truncate font-mono text-[9px] leading-none opacity-80 tabular-nums">
                          {formatCompactHour(block.startHour)}–{formatCompactHour(block.endHour)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
