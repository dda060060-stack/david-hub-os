import { Meeting, PlannerBlock, PlannerCategory, PlannerGoal } from '../../types';
import { getColumnDate } from '../../services/sync';

export const PERSONAL_PLANNING_STORAGE_KEY = 'hub_techgenie_personal_planning_v1';
export const PLANIFICATION_MODE_STORAGE_KEY = 'hub_techgenie_planification_mode';

export interface PersonalPlanningState {
  version: 1;
  blocks: PlannerBlock[];
  goals: PlannerGoal[];
}

export const PLANNER_CATEGORIES: {
  id: PlannerCategory;
  label: string;
  blockClass: string;
  chipClass: string;
}[] = [
  {
    id: 'project',
    label: 'Projet',
    blockClass: 'bg-brand-blue text-white',
    chipClass: 'bg-brand-blue text-white',
  },
  {
    id: 'class',
    label: 'Cours',
    blockClass: 'bg-fg-strong text-ink',
    chipClass: 'bg-fg-strong text-ink',
  },
  {
    id: 'study',
    label: 'Révision',
    blockClass: 'border border-brand-blue/40 bg-brand-blue/15 text-fg-strong',
    chipClass: 'border border-brand-blue/40 bg-brand-blue/15 text-fg-strong',
  },
  {
    id: 'event',
    label: 'Événement',
    blockClass: 'border border-line-strong bg-surface-deep text-fg-strong',
    chipClass: 'border border-line-strong bg-surface-deep text-fg-strong',
  },
  {
    id: 'break',
    label: 'Pause / Perso',
    blockClass: 'border border-dashed border-line-strong bg-transparent text-fg-muted',
    chipClass: 'border border-dashed border-line-strong bg-transparent text-fg-muted',
  },
];

export function getCategoryMeta(cat: PlannerCategory) {
  return PLANNER_CATEGORIES.find((c) => c.id === cat) ?? PLANNER_CATEGORIES[0];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getLocalMondayIso(date: Date = new Date()): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const jsDay = local.getDay(); // 0=Sun..6=Sat
  const diff = jsDay === 0 ? -6 : 1 - jsDay;
  local.setDate(local.getDate() + diff);
  return toLocalIsoDate(local);
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseLocalIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toLocalIsoDate(d);
}

export function formatMinutes(totalMin: number): string {
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${pad2(hh)}:${pad2(mm)}`;
}

export function formatMinutesCompact(totalMin: number): string {
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return mm === 0 ? `${pad2(hh)}h` : `${pad2(hh)}h${pad2(mm)}`;
}

export function formatDurationMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${pad2(m)}`;
}

export function makePlannerId(prefix = 'blk'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatWeekRangeLabel(weekStartIso: string): string {
  const start = parseLocalIsoDate(weekStartIso);
  const end = parseLocalIsoDate(addDaysIso(weekStartIso, 6));
  const sameMonth = start.getMonth() === end.getMonth();
  const monthShort = (d: Date) =>
    d.toLocaleDateString('fr-FR', { month: 'short' }).replace(/\.$/, '');
  if (sameMonth) {
    return `${start.getDate()} – ${end.getDate()} ${monthShort(end)} ${end.getFullYear()}`;
  }
  return `${start.getDate()} ${monthShort(start)} – ${end.getDate()} ${monthShort(end)} ${end.getFullYear()}`;
}

export function loadPersonalPlanning(): PersonalPlanningState {
  try {
    const raw = localStorage.getItem(PERSONAL_PLANNING_STORAGE_KEY);
    if (!raw) return { version: 1, blocks: [], goals: [] };
    const parsed = JSON.parse(raw) as Partial<PersonalPlanningState>;
    const blocks = Array.isArray(parsed.blocks)
      ? parsed.blocks.filter(
          (b): b is PlannerBlock =>
            Boolean(b) &&
            typeof b.id === 'string' &&
            typeof b.title === 'string' &&
            typeof b.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(b.date) &&
            typeof b.startMin === 'number' &&
            typeof b.endMin === 'number' &&
            b.endMin > b.startMin
        )
      : [];
    const goals = Array.isArray(parsed.goals)
      ? parsed.goals.filter(
          (g): g is PlannerGoal =>
            Boolean(g) &&
            typeof g.id === 'string' &&
            typeof g.weekStart === 'string' &&
            typeof g.title === 'string'
        )
      : [];
    return { version: 1, blocks, goals };
  } catch {
    return { version: 1, blocks: [], goals: [] };
  }
}

export function savePersonalPlanning(state: PersonalPlanningState): void {
  try {
    localStorage.setItem(PERSONAL_PLANNING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function exportPersonalPlanningJson(state: PersonalPlanningState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mon-planning-${toLocalIsoDate(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedPlanningJson(raw: string): {
  ok: boolean;
  state?: PersonalPlanningState;
  error?: string;
} {
  try {
    const parsed = JSON.parse(raw) as Partial<PersonalPlanningState>;
    if (!parsed || !Array.isArray(parsed.blocks)) {
      return { ok: false, error: 'Fichier JSON invalide (liste de blocs manquante).' };
    }
    const blocks = parsed.blocks.filter(
      (b): b is PlannerBlock =>
        Boolean(b) &&
        typeof b.id === 'string' &&
        typeof b.title === 'string' &&
        typeof b.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(b.date) &&
        typeof b.startMin === 'number' &&
        typeof b.endMin === 'number' &&
        b.endMin > b.startMin
    );
    const goals = Array.isArray(parsed.goals)
      ? parsed.goals.filter(
          (g): g is PlannerGoal =>
            Boolean(g) &&
            typeof g.id === 'string' &&
            typeof g.weekStart === 'string' &&
            typeof g.title === 'string'
        )
      : [];
    return { ok: true, state: { version: 1, blocks, goals } };
  } catch {
    return { ok: false, error: 'Impossible de lire ce fichier JSON.' };
  }
}

/**
 * Adds a validated group meeting directly into local "Mon Planning"
 * without duplicating if already added for the same meeting code + date + time.
 */
export function addMeetingSlotToPersonalPlanning(
  meeting: Meeting,
  slot: { dayIndex: number; startHour: number; durationHours: number }
): { added: boolean; alreadyExists: boolean } {
  const state = loadPersonalPlanning();
  const resolved = getColumnDate(slot.dayIndex, meeting.type, meeting.weekStart);
  let dateIso: string;
  if (resolved) {
    dateIso = toLocalIsoDate(resolved);
  } else {
    const today = new Date();
    const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const jsDay = localToday.getDay();
    const todayMonIndex = jsDay === 0 ? 6 : jsDay - 1;
    const delta = (slot.dayIndex - todayMonIndex + 7) % 7;
    localToday.setDate(localToday.getDate() + delta);
    dateIso = toLocalIsoDate(localToday);
  }

  const startMin = Math.round(slot.startHour * 60);
  const endMin = Math.round((slot.startHour + slot.durationHours) * 60);

  const exists = state.blocks.some(
    (b) =>
      b.sourceMeetingCode === meeting.code &&
      b.date === dateIso &&
      b.startMin === startMin &&
      b.endMin === endMin
  );
  if (exists) return { added: false, alreadyExists: true };

  const newBlock: PlannerBlock = {
    id: makePlannerId('mtg'),
    title: meeting.title,
    date: dateIso,
    startMin,
    endMin,
    category: 'event',
    notes: `Réunion de groupe (code ${meeting.code})`,
    done: false,
    createdAt: new Date().toISOString(),
    sourceMeetingCode: meeting.code,
  };

  savePersonalPlanning({
    ...state,
    blocks: [...state.blocks, newBlock],
  });
  return { added: true, alreadyExists: false };
}
