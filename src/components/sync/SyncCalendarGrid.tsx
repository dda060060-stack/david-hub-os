import React from 'react';
import {
  formatHalfHour,
  getColumnDayShortLower,
  getSlotKey,
} from '../../services/sync';
import { Meeting } from '../../types';
import {
  CALENDAR_HALF_ROW_HEIGHT,
  formatAgendaHour,
  getDayNumberLabel,
  mergeCommonDayRuns,
  mergePersonalDayRuns,
} from './types';

interface BaseGridProps {
  meeting: Meeting;
  visibleHalfHours: number[];
}

interface PersonalGridProps extends BaseGridProps {
  mode: 'personal';
  selectedSlots: Set<string>;
  onPointerDownCell: (dayIndex: number, hour: number, pointerType: string) => void;
  onPointerEnterCell: (dayIndex: number, hour: number, pointerType: string) => void;
  onTapCell: (dayIndex: number, hour: number) => void;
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
  const { meeting, visibleHalfHours } = props;
  const startHalf = visibleHalfHours[0] ?? 7;
  const endHalfExclusive = (visibleHalfHours[visibleHalfHours.length - 1] ?? 18.5) + 0.5;
  const totalHeight = visibleHalfHours.length * CALENDAR_HALF_ROW_HEIGHT;
  const dayIndices = [0, 1, 2, 3, 4, 5, 6];

  return (
    <div className="overflow-x-auto rounded-xl border border-black/[0.08] bg-white select-none dark:border-white/[0.07] dark:bg-[#101012]">
      <div className="min-w-[440px]">
        {/* Column Header: REAL weekday from weekStart + date number */}
        <div
          className="grid border-b border-black/[0.08] dark:border-white/[0.07]"
          style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
        >
          <div />
          {dayIndices.map((d) => (
            <div
              key={d}
              className="flex flex-col items-center justify-center border-l border-black/[0.07] py-1.5 dark:border-white/[0.06]"
            >
              <span className="text-[11px] leading-none text-[#52525B]/80 dark:text-[#A1A1AA]/75">
                {getColumnDayShortLower(d, meeting.type, meeting.weekStart)}
              </span>
              <span className="mt-1 text-sm font-semibold leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                {getDayNumberLabel(d, meeting.type, meeting.weekStart)}
              </span>
            </div>
          ))}
        </div>

        {/* Body: Time Gutter + 7 Continuous Day Columns (30-min rows, labels only on full hours) */}
        <div
          className="grid"
          style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
        >
          {/* Time Gutter */}
          <div className="relative" style={{ height: totalHeight }}>
            {visibleHalfHours.map((half, i) => {
              if (!Number.isInteger(half)) return null;
              return (
                <span
                  key={half}
                  className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/70 tabular-nums dark:text-[#A1A1AA]/60"
                  style={{ top: i === 0 ? 2 : i * CALENDAR_HALF_ROW_HEIGHT - 5 }}
                >
                  {formatAgendaHour(half)}
                </span>
              );
            })}
            <span
              className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/55 tabular-nums dark:text-[#A1A1AA]/45"
              style={{ top: totalHeight - 10 }}
            >
              {formatAgendaHour(endHalfExclusive)}
            </span>
          </div>

          {/* 7 Day Columns */}
          {dayIndices.map((d) => {
            const dayShort = getColumnDayShortLower(d, meeting.type, meeting.weekStart);

            if (props.mode === 'personal') {
              const runs = mergePersonalDayRuns(d, props.selectedSlots, visibleHalfHours);
              return (
                <div
                  key={d}
                  className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                  style={{ height: totalHeight }}
                >
                  {visibleHalfHours.map((half, i) => {
                    const active = props.selectedSlots.has(getSlotKey(d, half));
                    const isHalfMark = !Number.isInteger(half);
                    return (
                      <button
                        key={half}
                        type="button"
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse') {
                            e.preventDefault();
                            props.onPointerDownCell(d, half, e.pointerType);
                          }
                        }}
                        onPointerEnter={(e) => {
                          if (e.pointerType === 'mouse') {
                            props.onPointerEnterCell(d, half, e.pointerType);
                          }
                        }}
                        onClick={(e) => {
                          // Touch/keyboard taps toggle cleanly without hijacking scroll
                          if (e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType === 'touch') {
                            props.onTapCell(d, half);
                          }
                        }}
                        aria-label={`${dayShort} ${formatHalfHour(half)}–${formatHalfHour(half + 0.5)} ${
                          active ? 'libre' : 'indisponible'
                        }`}
                        aria-pressed={active}
                        style={{
                          top: i * CALENDAR_HALF_ROW_HEIGHT,
                          height: CALENDAR_HALF_ROW_HEIGHT,
                        }}
                        className={`absolute inset-x-0 bg-transparent transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${
                          isHalfMark
                            ? 'border-b border-black/[0.09] dark:border-white/[0.08]'
                            : 'border-b border-dashed border-black/[0.04] dark:border-white/[0.04]'
                        }`}
                      />
                    );
                  })}

                  {runs.map((block) => {
                    const top = (block.startHour - startHalf) * 2 * CALENDAR_HALF_ROW_HEIGHT + 1;
                    const height = (block.endHour - block.startHour) * 2 * CALENDAR_HALF_ROW_HEIGHT - 2;
                    const dur = block.endHour - block.startHour;
                    return (
                      <div
                        key={`${block.startHour}-${block.endHour}`}
                        style={{ top, height }}
                        className="pointer-events-none absolute inset-x-[2px] flex items-start overflow-hidden rounded-[5px] bg-brand-blue px-1 py-0.5 text-[9px] font-medium leading-tight text-white/95"
                      >
                        {dur >= 1 && (
                          <span className="truncate font-mono tabular-nums">
                            {formatHalfHour(block.startHour)}–{formatHalfHour(block.endHour)}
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
              meeting.validatedSlot,
              visibleHalfHours
            );
            return (
              <div
                key={d}
                className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                style={{ height: totalHeight }}
              >
                {visibleHalfHours.map((half, i) => {
                  const isHalfMark = !Number.isInteger(half);
                  return (
                    <button
                      key={half}
                      type="button"
                      onClick={() => props.onInspectCell({ dayIndex: d, hour: half })}
                      onMouseEnter={() => props.onInspectCell({ dayIndex: d, hour: half })}
                      aria-label={`${dayShort} ${formatHalfHour(half)}–${formatHalfHour(half + 0.5)}`}
                      style={{
                        top: i * CALENDAR_HALF_ROW_HEIGHT,
                        height: CALENDAR_HALF_ROW_HEIGHT,
                      }}
                      className={`absolute inset-x-0 bg-transparent ${
                        isHalfMark
                          ? 'border-b border-black/[0.09] dark:border-white/[0.08]'
                          : 'border-b border-dashed border-black/[0.04] dark:border-white/[0.04]'
                      }`}
                    />
                  );
                })}

                {runs.map((block) => {
                  const top = (block.startHour - startHalf) * 2 * CALENDAR_HALF_ROW_HEIGHT + 1;
                  const height = (block.endHour - block.startHour) * 2 * CALENDAR_HALF_ROW_HEIGHT - 2;
                  const isSelected =
                    props.inspectedCell?.dayIndex === d &&
                    props.inspectedCell.hour >= block.startHour &&
                    props.inspectedCell.hour < block.endHour;
                  const blockClass =
                    block.kind === 'validated'
                      ? 'bg-[#141416] text-white font-semibold dark:bg-white dark:text-black'
                      : block.kind === 'best'
                        ? 'bg-brand-blue text-white font-semibold'
                        : 'bg-[#E7E3DC] text-[#27272A] dark:bg-[#242428] dark:text-[#E4E4E7]';
                  return (
                    <button
                      key={`${block.startHour}-${block.endHour}-${block.kind}`}
                      type="button"
                      onClick={() => props.onInspectCell({ dayIndex: d, hour: block.startHour })}
                      onMouseEnter={() => props.onInspectCell({ dayIndex: d, hour: block.startHour })}
                      title={`${dayShort} ${formatHalfHour(block.startHour)}–${formatHalfHour(block.endHour)} : ${block.count}/${props.totalParticipants} disponibles`}
                      style={{ top, height }}
                      className={`absolute inset-x-[2px] flex flex-col items-start justify-start overflow-hidden rounded-[5px] px-1 py-0.5 text-left transition-opacity ${blockClass} ${
                        isSelected ? 'ring-1 ring-fg-strong/60' : 'hover:opacity-95'
                      }`}
                    >
                      <span className="font-mono text-[9px] leading-none tabular-nums">
                        {block.count}/{props.totalParticipants}
                      </span>
                      {block.endHour - block.startHour >= 1.5 && (
                        <span className="mt-0.5 truncate font-mono text-[8.5px] leading-none opacity-80 tabular-nums">
                          {formatHalfHour(block.startHour)}–{formatHalfHour(block.endHour)}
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
