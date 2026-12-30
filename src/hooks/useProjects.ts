import { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CgeProject, VisibilityStatus } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';

const ADMIN_EMAIL = 'dda060060@gmail.com';

export type ProjectInput = Omit<CgeProject, 'id' | 'createdAt' | 'updatedAt'>;

function getCreatedAtMs(val: CgeProject['createdAt']): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object' && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().getTime();
  }
  return 0;
}

/**
 * Cleans undefined values (Firestore rejects undefined field values) and
 * ensures optional fields respect `firestore.rules` strictly.
 */
function buildProjectPayload(input: ProjectInput) {
  const payload: Record<string, unknown> = {
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 4000),
    status: input.status,
    progress: Math.max(0, Math.min(100, Math.round(Number(input.progress) || 0))),
    lead: (input.team?.trim() || input.lead?.trim() || 'Hub TechGenie').slice(0, 120),
  };

  if (input.deadline && input.deadline.trim()) {
    payload.deadline = input.deadline.trim().slice(0, 32);
  }
  if (input.imageUrl !== undefined) {
    payload.imageUrl = input.imageUrl.trim();
  }
  if (input.domain && input.domain.trim()) {
    payload.domain = input.domain.trim().slice(0, 80);
  }
  if (input.summary && input.summary.trim()) {
    payload.summary = input.summary.trim().slice(0, 300);
  }
  if (input.team && input.team.trim()) {
    payload.team = input.team.trim().slice(0, 160);
  }
  if (input.demoUrl !== undefined) {
    payload.demoUrl = input.demoUrl.trim().slice(0, 1000);
  }
  if (Array.isArray(input.skillsNeeded)) {
    payload.skillsNeeded = input.skillsNeeded
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  if (Array.isArray(input.resources)) {
    payload.resources = input.resources
      .filter((r) => r.label.trim() && r.url.trim())
      .slice(0, 15)
      .map((r) => ({
        id: r.id,
        label: r.label.trim().slice(0, 120),
        url: r.url.trim().slice(0, 1000),
        type: r.type,
      }));
  }
  if (typeof input.isSample === 'boolean') {
    payload.isSample = input.isSample;
  }
  if (input.visibility === 'draft' || input.visibility === 'published') {
    payload.visibility = input.visibility;
  }

  return payload;
}

export function useProjects() {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const [projects, setProjects] = useState<CgeProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    // Non-admin visitors strictly query published items; client-side sort avoids composite indexes
    const q = isAdmin
      ? query(collection(db, 'projects'))
      : query(collection(db, 'projects'), where('visibility', '==', 'published'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: CgeProject[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CgeProject, 'id'>),
          }))
          .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
        setProjects(rows);
        setLoading(false);
        setError(null);
      },
      () => {
        setError('Impossible de charger les projets pour le moment.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [isAdmin]);

  const createProject = useCallback(async (input: ProjectInput) => {
    if (!db) throw new Error('Base de données non disponible.');
    const payload = buildProjectPayload(input);
    await addDoc(collection(db, 'projects'), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }, []);

  const createProjectWithId = useCallback(async (docId: string, input: ProjectInput) => {
    if (!db) throw new Error('Base de données non disponible.');
    const payload = buildProjectPayload(input);
    await setDoc(doc(db, 'projects', docId), {
      ...payload,
      visibility: 'draft' as VisibilityStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }, []);

  const updateProject = useCallback(async (id: string, input: ProjectInput) => {
    if (!db) throw new Error('Base de données non disponible.');
    const payload = buildProjectPayload(input);
    await updateDoc(doc(db, 'projects', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  }, []);

  const setProjectVisibility = useCallback(async (id: string, visibility: VisibilityStatus) => {
    if (!db) throw new Error('Base de données non disponible.');
    await updateDoc(doc(db, 'projects', id), {
      visibility,
      updatedAt: serverTimestamp(),
    });
  }, []);

  const deleteProject = useCallback(async (id: string) => {
    if (!db) throw new Error('Base de données non disponible.');
    await deleteDoc(doc(db, 'projects', id));
  }, []);

  return {
    projects,
    loading,
    error,
    createProject,
    createProjectWithId,
    updateProject,
    setProjectVisibility,
    deleteProject,
  };
}
