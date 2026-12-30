import { collection, deleteDoc, doc, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { clearLocalData } from './storage';
import { PLANIFICATION_MODE_STORAGE_KEY } from '../components/sync/personalPlannerStorage';

export interface AdminExportPayload {
  schemaVersion: number;
  exportedAt: string;
  source: 'david-hub-os';
  counts: {
    resources: number;
    projects: number;
    announcements: number;
    meetings: number;
    meetingParticipants: number;
  };
  collections: {
    resources: Array<{ id: string; data: Record<string, unknown> }>;
    projects: Array<{ id: string; data: Record<string, unknown> }>;
    announcements: Array<{ id: string; data: Record<string, unknown> }>;
    meetings: Array<{
      id: string;
      data: Record<string, unknown>;
      participants: Array<{ id: string; data: Record<string, unknown> }>;
    }>;
  };
}

export interface AdminResetResult {
  resourcesDeleted: number;
  projectsDeleted: number;
  announcementsDeleted: number;
  meetingsDeleted: number;
  participantsDeleted: number;
}

function serializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') {
    if ('toDate' in val && typeof (val as { toDate?: unknown }).toDate === 'function') {
      try {
        return (val as { toDate: () => Date }).toDate().toISOString();
      } catch {
        return String(val);
      }
    }
    if (Array.isArray(val)) return val.map(serializeValue);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

function serializeDocData(raw: Record<string, unknown>): Record<string, unknown> {
  return serializeValue(raw) as Record<string, unknown>;
}

/**
 * Admin-only export of all live Firestore content collections (zero secrets/tokens/users).
 */
export async function exportAdminContentJson(): Promise<AdminExportPayload['counts']> {
  if (!db) throw new Error('Base de données non disponible.');

  const [resSnap, projSnap, annSnap, mtgSnap] = await Promise.all([
    getDocs(collection(db, 'resources')),
    getDocs(collection(db, 'projects')),
    getDocs(collection(db, 'announcements')),
    getDocs(collection(db, 'meetings')),
  ]);

  const resources = resSnap.docs.map((d) => ({ id: d.id, data: serializeDocData(d.data()) }));
  const projects = projSnap.docs.map((d) => ({ id: d.id, data: serializeDocData(d.data()) }));
  const announcements = annSnap.docs.map((d) => ({ id: d.id, data: serializeDocData(d.data()) }));

  let meetingParticipants = 0;
  const meetings: AdminExportPayload['collections']['meetings'] = [];
  for (const mDoc of mtgSnap.docs) {
    const pSnap = await getDocs(collection(db, 'meetings', mDoc.id, 'participants'));
    const participants = pSnap.docs.map((p) => ({ id: p.id, data: serializeDocData(p.data()) }));
    meetingParticipants += participants.length;
    meetings.push({
      id: mDoc.id,
      data: serializeDocData(mDoc.data()),
      participants,
    });
  }

  const counts: AdminExportPayload['counts'] = {
    resources: resources.length,
    projects: projects.length,
    announcements: announcements.length,
    meetings: meetings.length,
    meetingParticipants,
  };

  const payload: AdminExportPayload = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    source: 'david-hub-os',
    counts,
    collections: { resources, projects, announcements, meetings },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hub-techgenie-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);

  return counts;
}

/**
 * Admin-only controlled reset: deletes live content collections & clears local storage keys.
 * Leaves Firebase Auth, /users profiles, and admin account untouched.
 */
export async function resetAdminContent(): Promise<AdminResetResult> {
  if (!db) throw new Error('Base de données non disponible.');

  const result: AdminResetResult = {
    resourcesDeleted: 0,
    projectsDeleted: 0,
    announcementsDeleted: 0,
    meetingsDeleted: 0,
    participantsDeleted: 0,
  };

  const resSnap = await getDocs(collection(db, 'resources'));
  for (const d of resSnap.docs) {
    await deleteDoc(doc(db, 'resources', d.id));
    result.resourcesDeleted += 1;
  }

  const projSnap = await getDocs(collection(db, 'projects'));
  for (const d of projSnap.docs) {
    await deleteDoc(doc(db, 'projects', d.id));
    result.projectsDeleted += 1;
  }

  const annSnap = await getDocs(collection(db, 'announcements'));
  for (const d of annSnap.docs) {
    await deleteDoc(doc(db, 'announcements', d.id));
    result.announcementsDeleted += 1;
  }

  const mtgSnap = await getDocs(collection(db, 'meetings'));
  for (const mDoc of mtgSnap.docs) {
    const pSnap = await getDocs(collection(db, 'meetings', mDoc.id, 'participants'));
    for (const pDoc of pSnap.docs) {
      await deleteDoc(doc(db, 'meetings', mDoc.id, 'participants', pDoc.id));
      result.participantsDeleted += 1;
    }
    await deleteDoc(doc(db, 'meetings', mDoc.id));
    result.meetingsDeleted += 1;
  }

  clearLocalData();
  try {
    localStorage.removeItem(PLANIFICATION_MODE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }

  return result;
}
