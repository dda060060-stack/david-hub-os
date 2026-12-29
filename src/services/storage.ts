import { doc, getDoc, onSnapshot, setDoc, Unsubscribe } from 'firebase/firestore';
import { HubData } from '../types';
import { createSeedData } from '../data/seedData';
import { db } from './firebase';

const LOCAL_STORAGE_KEY = 'david-hub-os::v1';

export function loadLocalData(): HubData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      saveLocalData(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<HubData>;
    const seed = createSeedData();
    return {
      ...seed,
      ...parsed,
      focusSettings: { ...seed.focusSettings, ...(parsed.focusSettings ?? {}) },
      habitLogs: parsed.habitLogs ?? seed.habitLogs,
    };
  } catch {
    return createSeedData();
  }
}

export function clearLocalData(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch (err) {
    console.warn('[David HUB OS] Échec de suppression localStorage:', err);
  }
}

export function saveLocalData(data: HubData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[David HUB OS] Échec de sauvegarde localStorage:', err);
  }
}

export async function fetchCloudData(userId: string): Promise<HubData | null> {
  if (!db) return null;
  const ref = doc(db, 'users', userId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const payload = snap.data() as { data?: HubData };
  return payload.data ?? null;
}

export async function saveCloudData(userId: string, data: HubData): Promise<void> {
  if (!db) return;
  const ref = doc(db, 'users', userId);
  await setDoc(
    ref,
    {
      data,
      updatedAt: data.updatedAt,
    },
    { merge: true }
  );
}

export function subscribeCloudData(
  userId: string,
  onData: (data: HubData) => void,
  onError: (err: Error) => void
): Unsubscribe | null {
  if (!db) return null;
  const ref = doc(db, 'users', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const payload = snap.data() as { data?: HubData };
        if (payload.data) onData(payload.data);
      }
    },
    (err) => onError(err)
  );
}

export function exportHubDataJson(data: HubData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `david-hub-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
