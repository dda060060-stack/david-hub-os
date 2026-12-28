import { DAYS_OF_WEEK, DayOfWeek, DailyHabitLog, HabitItem } from '../types';

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateKeyOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getTodayKey(d);
}

export function getFutureDateTimeInput(daysOffset: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(hour).padStart(2, '0');
  const min = String(minute).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

export function getFrenchDayName(date: Date = new Date()): DayOfWeek | null {
  const jsDay = date.getDay(); // 0=Sun, 1=Mon...6=Sat
  if (jsDay === 0) return null;
  return DAYS_OF_WEEK[jsDay - 1] ?? null;
}

export function formatFrenchDate(dateInput: string | Date, includeTime = false): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  };
  if (includeTime) {
    options.hour = '2-digit';
    options.minute = '2-digit';
  }
  return new Intl.DateTimeFormat('fr-FR', options).format(date);
}

export function formatLongDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export interface CountdownResult {
  days: number;
  hours: number;
  minutes: number;
  isPast: boolean;
  isUrgent: boolean; // <= 48h
  label: string;
}

export function getCountdown(targetIso: string, now: number = Date.now()): CountdownResult {
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, isPast: false, isUrgent: false, label: 'Date invalide' };
  }
  const diff = target - now;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, isPast: true, isUrgent: false, label: 'Échéance passée' };
  }
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const isUrgent = diff <= 48 * 3600 * 1000;

  let label = '';
  if (days > 0) {
    label = `${days}j ${String(hours).padStart(2, '0')}h`;
  } else if (hours > 0) {
    label = `${hours}h ${String(minutes).padStart(2, '0')}m`;
  } else {
    label = `${minutes} min`;
  }

  return { days, hours, minutes, isPast: false, isUrgent, label };
}

/**
 * Computes consecutive days where at least 60% of current habits were completed.
 * Counts today if already >= 60%, otherwise checks starting from yesterday so
 * an active streak isn't prematurely broken mid-day.
 */
export function computeHabitStreak(
  habits: HabitItem[],
  habitLogs: Record<string, DailyHabitLog>
): number {
  if (habits.length === 0) return 0;
  const threshold = Math.max(1, Math.ceil(habits.length * 0.6));
  const validIds = new Set(habits.map((h) => h.id));

  const isDayComplete = (dateKey: string): boolean => {
    const log = habitLogs[dateKey];
    if (!log) return false;
    const count = log.completedIds.filter((id) => validIds.has(id)).length;
    return count >= threshold;
  };

  let streak = 0;
  const cursor = new Date();
  const todayKey = getTodayKey(cursor);

  if (!isDayComplete(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (isDayComplete(getTodayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
    if (streak > 3650) break;
  }

  return streak;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
