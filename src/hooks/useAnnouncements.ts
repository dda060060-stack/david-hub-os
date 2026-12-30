import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Announcement } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';

const ADMIN_EMAIL = 'dda060060@gmail.com';

function getCreatedAtMs(val: Announcement['createdAt']): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    return val.toDate().getTime();
  }
  return 0;
}

export function useAnnouncements() {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    // Non-admin visitors strictly query published items; client-side sort avoids composite indexes
    const q = isAdmin
      ? query(collection(db, 'announcements'))
      : query(collection(db, 'announcements'), where('visibility', '==', 'published'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: Announcement[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Announcement, 'id'>),
          }))
          .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
        setAnnouncements(rows);
        setLoading(false);
        setError(null);
      },
      () => {
        setError('Impossible de charger les annonces pour le moment.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [isAdmin]);

  return { announcements, loading, error };
}
