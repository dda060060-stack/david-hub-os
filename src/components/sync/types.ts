import { Meeting, MeetingType } from '../../types';
import { SYNC_END_HOUR, SYNC_HOURS, getSlotKey } from '../../services/sync';

export const CALENDAR_ROW_HEIGHT = 28; // compact Google Agenda row height (15h = 420px)
export const CALENDAR_DAYS_LOWER = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;

export const MODE_LABELS = {
  manual: 'Manuel',
  academic: 'Académique',
  ai: 'IA',
} as const;

export interface DetectedBusySlot {
  dayIndex: number;
  startHour: number;
  endHour: number;
  label: string;
}

export interface MergedBlock {
  startHour: number;
  endHour: number; // exclusive
  count: number;
  kind: 'mine' | 'partial' | 'best' | 'validated';
}

export type SyncStep = 1 | 2 | 3;

export function getDayNumberLabel(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): string {
  if (type !== 'week' || !weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return `${dayIndex + 1}`;
  }
  const [y, m, d] = weekStart.split('-').map(Number);
  const date = new Date(y, m - 1, d + dayIndex);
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

export function mergePersonalDayRuns(dayIndex: number, selectedSlots: Set<string>): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let runStart: number | null = null;
  for (const h of SYNC_HOURS) {
    const active = selectedSlots.has(getSlotKey(dayIndex, h));
    if (active && runStart === null) {
      runStart = h;
    } else if (!active && runStart !== null) {
      blocks.push({ startHour: runStart, endHour: h, count: 1, kind: 'mine' });
      runStart = null;
    }
  }
  if (runStart !== null) {
    blocks.push({ startHour: runStart, endHour: SYNC_END_HOUR, count: 1, kind: 'mine' });
  }
  return blocks;
}

export function mergeCommonDayRuns(
  dayIndex: number,
  heatmapCounts: Map<string, number>,
  maxCount: number,
  validatedSlot: Meeting['validatedSlot']
): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let current: MergedBlock | null = null;

  for (const h of SYNC_HOURS) {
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

    if (current && current.kind === kind && current.count === count && current.endHour === h) {
      current.endHour = h + 1;
    } else {
      if (current) blocks.push(current);
      current = { startHour: h, endHour: h + 1, count, kind };
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

export function formatCompactHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}h`;
}

export function formatAgendaHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}
