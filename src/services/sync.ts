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

export const SYNC_START_HOUR = 7;
export const SYNC_END_HOUR = 22; // exclusive upper bound => unit slots 7..21 (15 hours/day)
export const SYNC_HOURS: number[] = Array.from(
  { length: SYNC_END_HOUR - SYNC_START_HOUR },
  (_, i) => SYNC_START_HOUR + i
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
  return `${dayIndex}-${hour}`;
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

export function formatDayHeader(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string,
  short = false
): string {
  const label = short ? SYNC_DAYS_SHORT[dayIndex] : SYNC_DAYS[dayIndex];
  if (type !== 'week' || !weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return label;
  }
  const [y, m, d] = weekStart.split('-').map(Number);
  const date = new Date(y, m - 1, d + dayIndex);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return short ? `${label} ${dd}/${mm}` : `${label} ${dd}/${mm}`;
}

export function formatHourRange(startHour: number, durationHours: number): string {
  const endHour = startHour + durationHours;
  return `${String(startHour).padStart(2, '0')}h–${String(endHour).padStart(2, '0')}h`;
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
  const startStr = `${String(slot.startHour).padStart(2, '0')}h`;
  const endStr = `${String(slot.startHour + slot.durationHours).padStart(2, '0')}h`;
  return [
    `📅 ${meeting.title}`,
    `✅ Créneau ${isValidated ? 'validé' : 'recommandé'} : ${dayLabel} de ${startStr} à ${endStr}`,
    `👥 Disponibles : ${availableCount}/${totalParticipants} participants`,
    `🔗 Lien pour voir / répondre : ${link}`,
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
 * Converts user's AcademicModule courses into freeSlots by marking
 * all non-course hours within 07h–22h (Mon–Sun) as free.
 */
export function computeFreeSlotsFromCourses(courses: Course[]): string[] {
  const busy = new Set<string>();
  for (const c of courses) {
    const dayIndex = DAY_NAME_TO_INDEX[c.day];
    if (dayIndex === undefined) continue;
    const start = parseHour(c.startTime);
    const end = parseHour(c.endTime);
    if (start === null || end === null || end <= start) continue;
    for (const h of SYNC_HOURS) {
      // Slot [h, h+1) overlaps course [start, end)
      if (start < h + 1 && end > h) {
        busy.add(getSlotKey(dayIndex, h));
      }
    }
  }
  const free: string[] = [];
  for (let d = 0; d < 7; d++) {
    for (const h of SYNC_HOURS) {
      const key = getSlotKey(d, h);
      if (!busy.has(key)) free.push(key);
    }
  }
  return free;
}

/**
 * Computes top N consecutive common slots of length durationHours.
 */
export function computeTopCommonSlots(
  participants: MeetingParticipant[],
  durationHours: number,
  startHour = SYNC_START_HOUR,
  endHour = SYNC_END_HOUR,
  limit = 3
): CommonSlotCandidate[] {
  const total = participants.length;
  if (total === 0) return [];

  const slotSets = participants.map((p) => ({
    name: p.name,
    slots: new Set(p.freeSlots || []),
  }));

  const candidates: CommonSlotCandidate[] = [];
  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    for (let h = startHour; h + durationHours <= endHour; h++) {
      const availableNames: string[] = [];
      const unavailableNames: string[] = [];
      for (const p of slotSets) {
        let allFree = true;
        for (let offset = 0; offset < durationHours; offset++) {
          if (!p.slots.has(getSlotKey(dayIndex, h + offset))) {
            allFree = false;
            break;
          }
        }
        if (allFree) availableNames.push(p.name);
        else unavailableNames.push(p.name);
      }
      const availableCount = availableNames.length;
      if (availableCount > 0) {
        candidates.push({
          dayIndex,
          startHour: h,
          durationHours,
          availableCount,
          totalParticipants: total,
          ratio: Math.round((availableCount / total) * 100),
          availableNames,
          unavailableNames,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.availableCount !== a.availableCount) return b.availableCount - a.availableCount;
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return a.startHour - b.startHour;
  });

  // Prefer non-overlapping slots first so the Top 3 shows genuinely distinct options
  const picked: CommonSlotCandidate[] = [];
  for (const c of candidates) {
    if (picked.length >= limit) break;
    const overlaps = picked.some(
      (p) =>
        p.dayIndex === c.dayIndex &&
        c.startHour < p.startHour + p.durationHours &&
        c.startHour + c.durationHours > p.startHour
    );
    if (!overlaps) picked.push(c);
  }
  return picked;
}

export function computeSlotAvailability(
  participants: MeetingParticipant[],
  dayIndex: number,
  startHour: number,
  durationHours = 1
): { availableNames: string[]; unavailableNames: string[] } {
  const availableNames: string[] = [];
  const unavailableNames: string[] = [];
  for (const p of participants) {
    const set = new Set(p.freeSlots || []);
    let ok = true;
    for (let offset = 0; offset < durationHours; offset++) {
      if (!set.has(getSlotKey(dayIndex, startHour + offset))) {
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

  // Ensure uniqueness up to 5 attempts if auto-generated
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
  const validSlots = Array.from(new Set(data.freeSlots)).slice(0, 112);

  await setDoc(doc(db, 'meetings', cleanCode, 'participants', participantId), {
    name: data.name.trim().slice(0, 50),
    affiliation: (data.affiliation ?? '').trim().slice(0, 80),
    mode: data.mode,
    freeSlots: validSlots,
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
  // Best-effort cleanup of participants subcollection before deleting room doc
  const partSnap = await getDocs(collection(db, 'meetings', cleanCode, 'participants'));
  await Promise.all(partSnap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'meetings', cleanCode));
}
