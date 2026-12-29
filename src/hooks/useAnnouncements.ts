import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Announcement } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';

export function useAnnouncements() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: Announcement[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Announcement, 'id'>),
        }));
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
  }, []);

  return { announcements, loading, error };
}
