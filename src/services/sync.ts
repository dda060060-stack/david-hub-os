import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  CommonSlotCandidate,
  Course,
  DayOfWeek,
  Meeting,
  MeetingDurationHours,
  MeetingParticipant,
  MeetingType,
  MeetingValidatedSlot,
  ParticipantMode,
} from '../types';

export const SYNC_DAYS = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const;

export const SYNC_DAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
export const SYNC_DAYS_LOWER = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;

export const SYNC_EARLY_START_HOUR = 6;
export const SYNC_START_HOUR = 7;
export const SYNC_DEFAULT_END_HOUR = 19; // exclusive => 07:00..18:30
export const SYNC_END_HOUR = 22; // legacy room upper bound
export const SYNC_EXTENDED_END_HOUR = 23; // allows 22:30 slot cleanly

export const SYNC_HOURS: number[] = Array.from(
  { length: SYNC_END_HOUR - SYNC_START_HOUR },
  (_, i) => SYNC_START_HOUR + i
);

export const SYNC_ALL_HALF_HOURS: number[] = Array.from(
  { length: (SYNC_EXTENDED_END_HOUR - SYNC_EARLY_START_HOUR) * 2 },
  (_, i) => SYNC_EARLY_START_HOUR + i * 0.5
);

export const ADMIN_EMAIL = 'dda060060@gmail.com';
export const SYNC_BASE_URL = 'https://david-hub-os.vercel.app';

const GUEST_STORAGE_PREFIX = 'hub-techgenie-sync-guest::';

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function generateRoomCode(prefix = 'TECH'): string {
  const digits = Math.floor(100 + Math.random() * 900);
  const cleanPrefix = normalizeRoomCode(prefix).slice(0, 6) || 'TECH';
  return `${cleanPrefix}-${digits}`;
}

export function getSlotKey(dayIndex: number, hour: number): string {
  // Normalize cleanly: integer => "d-h", half-hour => "d-h.5"
  const rounded = Math.round(hour * 2) / 2;
  return `${dayIndex}-${rounded}`;
}

/**
 * Expands Firestore stored `freeSlots` into a Set of 30-minute slot keys ("d-h" or "d-h.5").
 * Backward-compatible encoding:
 * - Legacy integer "d-h" (no decimal) => expands to BOTH h (:00) and h+0.5 (:30)
 * - Explicit "d-h.0" => ONLY h (:00)
 * - Explicit "d-h.5" => ONLY h+0.5 (:30)
 */
export function expandStorageSlotsToHalfSet(rawSlots?: string[]): Set<string> {
  const result = new Set<string>();
  if (!Array.isArray(rawSlots)) return result;

  for (const raw of rawSlots) {
    const m = String(raw).trim().match(/^(\d+)-(\d+)(\.(0|5))?$/);
    if (!m) continue;
    const dayIndex = Number(m[1]);
    const intHour = Number(m[2]);
    const frac = m[4];
    if (!Number.isFinite(dayIndex) || !Number.isFinite(intHour)) continue;
    if (dayIndex < 0 || dayIndex > 6) continue;

    if (frac === '0') {
      result.add(`${dayIndex}-${intHour}`);
    } else if (frac === '5') {
      result.add(`${dayIndex}-${intHour}.5`);
    } else {
      // Legacy integer full-hour entry covers both half-hours
      result.add(`${dayIndex}-${intHour}`);
      result.add(`${dayIndex}-${intHour}.5`);
    }
  }
  return result;
}

/**
 * Compacts a Set of 30-minute slot keys back to Firestore storage format.
 * Pairs of (h, h+0.5) are packed into a single legacy integer "d-h" entry so:
 * 1) Full hours stay compact inside firestore.rules' `freeSlots.size() <= 112` limit
 * 2) Old clients reading integer hours still understand full hours
 * Solo halves are encoded as "d-h.0" or "d-h.5".
 */
export function compactHalfSetForStorage(halfSet: Set<string>): string[] {
  const packed: string[] = [];
  for (let d = 0; d < 7; d++) {
    for (let h = SYNC_EARLY_START_HOUR; h < SYNC_EXTENDED_END_HOUR; h++) {
      const hasFirst = halfSet.has(`${d}-${h}`);
      const hasSecond = halfSet.has(`${d}-${h}.5`);
      if (hasFirst && hasSecond) {
        packed.push(`${d}-${h}`);
      } else if (hasFirst) {
        packed.push(`${d}-${h}.0`);
      } else if (hasSecond) {
        packed.push(`${d}-${h}.5`);
      }
    }
  }
  return packed;
}

export function formatHalfHour(hour: number): string {
  const totalMin = Math.round(hour * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return mm === 0 ? `${String(hh).padStart(2, '0')}h` : `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}`;
}

export function formatHalfHourColon(hour: number): string {
  const totalMin = Math.round(hour * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDurationLabel(hours: number): string {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function getOrCreateGuestParticipantId(code: string): string {
  const key = `${GUEST_STORAGE_PREFIX}${normalizeRoomCode(code)}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing && existing.length >= 6) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `guest-${crypto.randomUUID()}`
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getMeetingShareUrl(code: string): string {
  return `${SYNC_BASE_URL}/?sync=${encodeURIComponent(normalizeRoomCode(code))}`;
}

export function getMondayIso(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dt = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dt}`;
}

/**
 * Resolves the real local Date for column `dayIndex` (0..6) using `weekStart` (YYYY-MM-DD).
 * Uses explicit local year/month/day constructor to avoid UTC timezone shifts.
 */
export function getColumnDate(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): Date | null {
  if (type !== 'week' || !weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return null;
  }
  const [y, m, d] = weekStart.split('-').map(Number);
  return new Date(y, m - 1, d + dayIndex);
}

/**
 * Returns the TRUE weekday index (0=Lun .. 6=Dim) for column `dayIndex`.
 * Fixes the bug where non-Monday `weekStart` values (e.g. Wednesday 2026-12-30)
 * displayed hardcoded `lun 30` instead of `mer 30`.
 */
export function getRealWeekdayIndex(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): number {
  const date = getColumnDate(dayIndex, type, weekStart);
  if (!date) return dayIndex % 7;
  return (date.getDay() + 6) % 7; // JS 0=Sun..6=Sat => 0=Mon..6=Sun
}

export function getColumnDayShortLower(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): string {
  return SYNC_DAYS_LOWER[getRealWeekdayIndex(dayIndex, type, weekStart)];
}

export function getColumnDayShort(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): string {
  return SYNC_DAYS_SHORT[getRealWeekdayIndex(dayIndex, type, weekStart)];
}

export function formatDayHeader(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string,
  short = false
): string {
  const realIdx = getRealWeekdayIndex(dayIndex, type, weekStart);
  const label = short ? SYNC_DAYS_SHORT[realIdx] : SYNC_DAYS[realIdx];
  const date = getColumnDate(dayIndex, type, weekStart);
  if (!date) return label;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${label} ${dd}/${mm}`;
}

export function formatHourRange(startHour: number, durationHours: number): string {
  const endHour = startHour + durationHours;
  return `${formatHalfHour(startHour)}–${formatHalfHour(endHour)}`;
}

export function buildWhatsappRecap(
  meeting: Meeting,
  slot: { dayIndex: number; startHour: number; durationHours: number } | null,
  availableCount: number,
  totalParticipants: number,
  isValidated: boolean
): string {
  const link = getMeetingShareUrl(meeting.code);
  if (!slot) {
    return [
      `📅 ${meeting.title}`,
      `👥 Participants enregistrés : ${totalParticipants}`,
      `🔗 Lien pour voir / répondre : ${link}`,
    ].join('\n');
  }
  const dayLabel = formatDayHeader(slot.dayIndex, meeting.type, meeting.weekStart, false);
  const startStr = formatHalfHour(slot.startHour);
  const endStr = formatHalfHour(slot.startHour + slot.durationHours);
  return [
    `📅 ${meeting.title}`,
    `✅ Créneau ${isValidated ? 'validé' : 'recommandé'} : ${dayLabel} de ${startStr} à ${endStr}`,
    `👥 Disponibles : ${availableCount}/${totalParticipants} participants`,
    `🔗 Lien pour voir / répondre : ${link}`,
  ].join('\n');
}

export function buildWhatsappTiebreakRecap(
  meeting: Meeting,
  topSlots: CommonSlotCandidate[]
): string {
  const link = getMeetingShareUrl(meeting.code);
  const lines = topSlots.slice(0, 3).map((s, i) => {
    const dayLabel = formatDayHeader(s.dayIndex, meeting.type, meeting.weekStart, false);
    return `${i + 1}. ${dayLabel} ${formatHourRange(s.startHour, s.durationHours)} (${s.availableCount}/${s.totalParticipants} · ${s.ratio}%)`;
  });
  return [
    `📅 ${meeting.title}`,
    `Aucun créneau à 100% pour l’instant. Voici les 3 meilleures options :`,
    ...lines,
    `Merci de confirmer votre préférence ou d’ajuster vos dispos : ${link}`,
  ].join('\n');
}

const DAY_NAME_TO_INDEX: Record<DayOfWeek, number> = {
  Lundi: 0,
  Mardi: 1,
  Mercredi: 2,
  Jeudi: 3,
  Vendredi: 4,
  Samedi: 5,
};

function parseHour(timeStr: string): number | null {
  const m = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min)) return null;
  return h + min / 60;
}

/**
 * Converts user's AcademicModule courses into freeSlots (30-min keys).
 */
export function computeFreeSlotsFromCourses(courses: Course[]): string[] {
  const busy = new Set<string>();
  for (const c of courses) {
    const dayIndex = DAY_NAME_TO_INDEX[c.day];
    if (dayIndex === undefined) continue;
    const start = parseHour(c.startTime);
    const end = parseHour(c.endTime);
    if (start === null || end === null || end <= start) continue;
    for (const h of SYNC_ALL_HALF_HOURS) {
      if (start < h + 0.5 && end > h) {
        busy.add(getSlotKey(dayIndex, h));
      }
    }
  }
  const free = new Set<string>();
  for (let d = 0; d < 7; d++) {
    for (const h of SYNC_ALL_HALF_HOURS) {
      if (h < SYNC_START_HOUR || h >= SYNC_END_HOUR) continue;
      const key = getSlotKey(d, h);
      if (!busy.has(key)) free.add(key);
    }
  }
  return compactHalfSetForStorage(free);
}

/**
 * Computes top N consecutive common slots of length `durationHours` (supports 0.5 steps).
 * Transparent ranking:
 * 1. Unanimity / highest availableCount
 * 2. Longest continuous free run at that same participant count
 * 3. Daytime hours (08:00–19:00) prioritized over early/late
 * 4. Earliest day & start time
 */
export function computeTopCommonSlots(
  participants: MeetingParticipant[],
  durationHours: number,
  startHour = SYNC_EARLY_START_HOUR,
  endHour = SYNC_EXTENDED_END_HOUR,
  limit = 3
): CommonSlotCandidate[] {
  const total = participants.length;
  if (total === 0) return [];

  const stepCount = Math.max(1, Math.round(durationHours * 2));
  const halfStart = Math.round(startHour * 2) / 2;
  const halfEnd = Math.round(endHour * 2) / 2;

  const slotSets = participants.map((p) => ({
    name: p.name,
    slots: expandStorageSlotsToHalfSet(p.freeSlots),
  }));

  type RankedCandidate = CommonSlotCandidate & { runLength: number; isDaytime: boolean };
  const candidates: RankedCandidate[] = [];

  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    for (let h = halfStart; h + durationHours <= halfEnd + 1e-6; h += 0.5) {
      const availableNames: string[] = [];
      const unavailableNames: string[] = [];

      for (const p of slotSets) {
        let allFree = true;
        for (let step = 0; step < stepCount; step++) {
          if (!p.slots.has(getSlotKey(dayIndex, h + step * 0.5))) {
            allFree = false;
            break;
          }
        }
        if (allFree) availableNames.push(p.name);
        else unavailableNames.push(p.name);
      }

      const availableCount = availableNames.length;
      if (availableCount === 0) continue;

      // Measure continuous run length where ALL those available participants remain free
      let runLength = stepCount;
      for (let ext = h + stepCount * 0.5; ext < halfEnd; ext += 0.5) {
        const key = getSlotKey(dayIndex, ext);
        const allStillFree = availableNames.every((name) => {
          const p = slotSets.find((x) => x.name === name);
          return p ? p.slots.has(key) : false;
        });
        if (allStillFree) runLength++;
        else break;
      }

      const isDaytime = h >= 8 && h + durationHours <= 19;

      candidates.push({
        dayIndex,
        startHour: h,
        durationHours,
        availableCount,
        totalParticipants: total,
        ratio: Math.round((availableCount / total) * 100),
        availableNames,
        unavailableNames,
        runLength,
        isDaytime,
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.availableCount !== a.availableCount) return b.availableCount - a.availableCount;
    if (b.runLength !== a.runLength) return b.runLength - a.runLength;
    if (a.isDaytime !== b.isDaytime) return a.isDaytime ? -1 : 1;
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return a.startHour - b.startHour;
  });

  // Prefer non-overlapping options so Top 3 stays genuinely distinct
  const picked: CommonSlotCandidate[] = [];
  for (const c of candidates) {
    if (picked.length >= limit) break;
    const overlaps = picked.some(
      (p) =>
        p.dayIndex === c.dayIndex &&
        c.startHour < p.startHour + p.durationHours &&
        c.startHour + c.durationHours > p.startHour
    );
    if (!overlaps) {
      picked.push({
        dayIndex: c.dayIndex,
        startHour: c.startHour,
        durationHours: c.durationHours,
        availableCount: c.availableCount,
        totalParticipants: c.totalParticipants,
        ratio: c.ratio,
        availableNames: c.availableNames,
        unavailableNames: c.unavailableNames,
      });
    }
  }
  return picked;
}

export function computeSlotAvailability(
  participants: MeetingParticipant[],
  dayIndex: number,
  startHour: number,
  durationHours = 0.5
): { availableNames: string[]; unavailableNames: string[] } {
  const stepCount = Math.max(1, Math.round(durationHours * 2));
  const availableNames: string[] = [];
  const unavailableNames: string[] = [];
  for (const p of participants) {
    const set = expandStorageSlotsToHalfSet(p.freeSlots);
    let ok = true;
    for (let step = 0; step < stepCount; step++) {
      if (!set.has(getSlotKey(dayIndex, startHour + step * 0.5))) {
        ok = false;
        break;
      }
    }
    if (ok) availableNames.push(p.name);
    else unavailableNames.push(p.name);
  }
  return { availableNames, unavailableNames };
}

// =============================================================================
// Firestore Operations
// =============================================================================

export async function createMeetingRoom(params: {
  title: string;
  type: MeetingType;
  weekStart?: string;
  durationHours: MeetingDurationHours;
  creatorUid: string;
  creatorName: string;
  preferredCode?: string;
}): Promise<Meeting> {
  if (!db) throw new Error('Base de données indisponible.');

  let code = params.preferredCode
    ? normalizeRoomCode(params.preferredCode).slice(0, 16)
    : generateRoomCode('TECH');

  if (code.length < 3) code = generateRoomCode('TECH');

  for (let i = 0; i < 5; i++) {
    const existing = await getDoc(doc(db, 'meetings', code));
    if (!existing.exists()) break;
    if (params.preferredCode) {
      throw new Error(`Le code ${code} est déjà utilisé. Choisissez-en un autre.`);
    }
    code = generateRoomCode('TECH');
  }

  const payload: Record<string, unknown> = {
    code,
    title: params.title.trim(),
    type: params.type,
    durationHours: params.durationHours,
    startHour: SYNC_START_HOUR,
    endHour: SYNC_END_HOUR,
    validatedSlot: null,
    creatorUid: params.creatorUid,
    creatorName: params.creatorName.trim() || 'Organisateur',
    createdAt: serverTimestamp(),
  };

  if (params.type === 'week' && params.weekStart) {
    payload.weekStart = params.weekStart;
  }

  await setDoc(doc(db, 'meetings', code), payload);

  return {
    code,
    title: params.title.trim(),
    type: params.type,
    weekStart: params.type === 'week' ? params.weekStart : undefined,
    durationHours: params.durationHours,
    startHour: SYNC_START_HOUR,
    endHour: SYNC_END_HOUR,
    validatedSlot: null,
    creatorUid: params.creatorUid,
    creatorName: params.creatorName.trim() || 'Organisateur',
  };
}

export async function getMeetingRoom(code: string): Promise<Meeting | null> {
  if (!db) return null;
  const clean = normalizeRoomCode(code);
  if (!clean) return null;
  const snap = await getDoc(doc(db, 'meetings', clean));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Meeting), code: snap.id };
}

export function subscribeMeetingRoom(
  code: string,
  onData: (meeting: Meeting | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) {
    onData(null);
    return () => {};
  }
  const clean = normalizeRoomCode(code);
  return onSnapshot(
    doc(db, 'meetings', clean),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as Meeting), code: snap.id });
    },
    (err) => onError?.(err)
  );
}

export function subscribeMeetingParticipants(
  code: string,
  onData: (participants: MeetingParticipant[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const clean = normalizeRoomCode(code);
  const q = query(collection(db, 'meetings', clean, 'participants'));
  return onSnapshot(
    q,
    (snap) => {
      const list: MeetingParticipant[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MeetingParticipant, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeMeetingsList(
  userUid: string | null,
  isAdmin: boolean,
  onData: (meetings: Meeting[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !userUid) {
    onData([]);
    return () => {};
  }
  const ref = collection(db, 'meetings');
  const q = isAdmin
    ? query(ref, orderBy('createdAt', 'desc'))
    : query(ref, where('creatorUid', '==', userUid));

  return onSnapshot(
    q,
    (snap) => {
      const list: Meeting[] = snap.docs.map((d) => ({
        ...(d.data() as Meeting),
        code: d.id,
      }));
      if (!isAdmin) {
        list.sort((a, b) => {
          const ta =
            a.createdAt && typeof a.createdAt === 'object' && 'toDate' in a.createdAt
              ? a.createdAt.toDate().getTime()
              : 0;
          const tb =
            b.createdAt && typeof b.createdAt === 'object' && 'toDate' in b.createdAt
              ? b.createdAt.toDate().getTime()
              : 0;
          return tb - ta;
        });
      }
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function saveMeetingParticipant(
  code: string,
  participantId: string,
  data: {
    name: string;
    affiliation?: string;
    mode: ParticipantMode;
    freeSlots: string[];
  }
): Promise<void> {
  if (!db) throw new Error('Base de données indisponible.');
  const cleanCode = normalizeRoomCode(code);
  const packedSlots = compactHalfSetForStorage(new Set(data.freeSlots));
  if (packedSlots.length > 112) {
    throw new Error(
      'Trop de créneaux fractionnés sélectionnés (limite de 112 blocs). Regroupez vos plages horaires en heures pleines.'
    );
  }

  await setDoc(doc(db, 'meetings', cleanCode, 'participants', participantId), {
    name: data.name.trim().slice(0, 50),
    affiliation: (data.affiliation ?? '').trim().slice(0, 80),
    mode: data.mode,
    freeSlots: packedSlots,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMeetingParticipant(code: string, participantId: string): Promise<void> {
  if (!db) throw new Error('Base de données indisponible.');
  const cleanCode = normalizeRoomCode(code);
  await deleteDoc(doc(db, 'meetings', cleanCode, 'participants', participantId));
}

export async function updateMeetingValidatedSlot(
  code: string,
  slot: MeetingValidatedSlot | null
): Promise<void> {
  if (!db) throw new Error('Base de données indisponible.');
  const cleanCode = normalizeRoomCode(code);
  await updateDoc(doc(db, 'meetings', cleanCode), {
    validatedSlot: slot,
  });
}

export async function deleteMeetingRoom(code: string): Promise<void> {
  if (!db) throw new Error('Base de données indisponible.');
  const cleanCode = normalizeRoomCode(code);
  const partSnap = await getDocs(collection(db, 'meetings', cleanCode, 'participants'));
  await Promise.all(partSnap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'meetings', cleanCode));
}
