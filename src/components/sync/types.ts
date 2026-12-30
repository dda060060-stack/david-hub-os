import { Meeting, MeetingType } from '../../types';
import {
  formatHalfHour,
  formatHalfHourColon,
  getColumnDate,
  getSlotKey,
} from '../../services/sync';

export const CALENDAR_HALF_ROW_HEIGHT = 18; // compact 30-min row height (1h = 36px, 12h = 432px)
export const CALENDAR_ROW_HEIGHT = 36;

export const MODE_LABELS = {
  manual: 'Manuel',
  academic: 'Académique',
  ai: 'Scan',
} as const;

export interface DetectedBusySlot {
  dayIndex: number;
  startHour: number;
  endHour: number;
  label: string;
}

export interface MergedBlock {
  startHour: number;
  endHour: number; // exclusive (supports 0.5 increments)
  count: number;
  kind: 'mine' | 'partial' | 'best' | 'validated';
}

export type SyncStep = 1 | 2 | 3;

export function getDayNumberLabel(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): string {
  const date = getColumnDate(dayIndex, type, weekStart);
  if (!date) return `${dayIndex + 1}`;
  return String(date.getDate());
}

export function isSlotInValidated(
  validated: Meeting['validatedSlot'],
  dayIndex: number,
  hour: number
): boolean {
  if (!validated) return false;
  return (
    validated.dayIndex === dayIndex &&
    hour >= validated.startHour &&
    hour < validated.startHour + validated.durationHours
  );
}

export function mergePersonalDayRuns(
  dayIndex: number,
  selectedSlots: Set<string>,
  halfHours: number[]
): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let runStart: number | null = null;
  let lastH = 0;

  for (const h of halfHours) {
    const active = selectedSlots.has(getSlotKey(dayIndex, h));
    if (active && runStart === null) {
      runStart = h;
      lastH = h;
    } else if (active && runStart !== null) {
      if (Math.abs(h - (lastH + 0.5)) < 1e-6) {
        lastH = h;
      } else {
        blocks.push({ startHour: runStart, endHour: lastH + 0.5, count: 1, kind: 'mine' });
        runStart = h;
        lastH = h;
      }
    } else if (!active && runStart !== null) {
      blocks.push({ startHour: runStart, endHour: lastH + 0.5, count: 1, kind: 'mine' });
      runStart = null;
    }
  }
  if (runStart !== null) {
    blocks.push({ startHour: runStart, endHour: lastH + 0.5, count: 1, kind: 'mine' });
  }
  return blocks;
}

export function mergeCommonDayRuns(
  dayIndex: number,
  heatmapCounts: Map<string, number>,
  maxCount: number,
  validatedSlot: Meeting['validatedSlot'],
  halfHours: number[]
): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let current: MergedBlock | null = null;

  for (const h of halfHours) {
    const count = heatmapCounts.get(getSlotKey(dayIndex, h)) ?? 0;
    const isVal = isSlotInValidated(validatedSlot, dayIndex, h);
    if (count === 0 && !isVal) {
      if (current) {
        blocks.push(current);
        current = null;
      }
      continue;
    }
    const kind: MergedBlock['kind'] = isVal
      ? 'validated'
      : maxCount > 0 && count === maxCount
        ? 'best'
        : 'partial';

    if (
      current &&
      current.kind === kind &&
      current.count === count &&
      Math.abs(current.endHour - h) < 1e-6
    ) {
      current.endHour = h + 0.5;
    } else {
      if (current) blocks.push(current);
      current = { startHour: h, endHour: h + 0.5, count, kind };
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

export function formatCompactHour(hour: number): string {
  return formatHalfHour(hour);
}

export function formatAgendaHour(hour: number): string {
  return formatHalfHourColon(hour);
}
