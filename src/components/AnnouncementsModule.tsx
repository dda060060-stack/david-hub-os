import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { ArrowUpRight, Edit3, Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import { Announcement, AnnouncementCategory } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { SpotlightCard } from './SpotlightCard';

const ADMIN_EMAIL = 'dda060060@gmail.com';
const CATEGORIES: AnnouncementCategory[] = ['Info', 'Mise à jour', 'Cours', 'Événement'];

function formatAnnouncementDate(val: Announcement['createdAt']): string {
  if (!val) return '';
  let date: Date | null = null;
  if (typeof val === 'string') {
    date = new Date(val);
  } else if (typeof val === 'object' && 'toDate' in val && typeof val.toDate === 'function') {
    date = val.toDate();
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function isSafeHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

export const AnnouncementsModule: React.FC = () => {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('Info');
  const [linkUrl, setLinkUrl] = useState('');
  const [pinned, setPinned] = useState(false);

  // Public real-time subscription (readable even without sign-in)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: Announcement[] = snap.docs.map((d) => {
          const data = d.data() as Omit<Announcement, 'id'>;
          return { id: d.id, ...data };
        });
        setItems(rows);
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

  const orderedItems = useMemo(() => {
    return [...items].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [items]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setCategory('Info');
    setLinkUrl('');
    setPinned(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category);
    setLinkUrl(item.linkUrl ?? '');
    setPinned(Boolean(item.pinned));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !isAdmin) return;
    if (!title.trim() || !content.trim()) {
      setFormError('Le titre et le contenu sont requis.');
      return;
    }
    if (!isSafeHttpsUrl(linkUrl)) {
      setFormError('Le lien optionnel doit commencer par https://');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        category,
        linkUrl: linkUrl.trim(),
        pinned,
        authorName: 'Hub TechGenie',
      };

      if (editing) {
        await updateDoc(doc(db, 'announcements', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'announcements'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch {
      setFormError('Impossible d’enregistrer l’annonce. Vérifiez vos droits administrateur.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!db || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'announcements', id));
    } catch {
      setError('Suppression impossible.');
    }
  };

  return (
    <div className="space-y-8 animate-appear">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-widest text-fg-subtle">
            Actualités en direct
          </p>
          <h1 className="font-display mt-2 flex items-center gap-3 text-3xl font-extrabold tracking-[-0.03em] text-fg-strong">
            <Megaphone className="h-6 w-6 shrink-0 text-fg-strong" />
            Annonces
          </h1>
          <p className="mt-2 max-w-[56ch] text-sm text-fg-muted">
            Informations officielles, mises à jour et événements de Hub TechGenie &amp; Projet Génie Électrique.
          </p>
        </div>

        {isAdmin && (
          <button type="button" onClick={openNew} className="hub-btn-primary shrink-0">
            <Plus className="h-4 w-4" />
            Nouvelle annonce
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-fg">
          {error}
        </div>
      )}

      {loading ? (
        <div className="hub-card p-10 text-center font-mono text-xs uppercase tracking-widest text-fg-subtle">
          Chargement des annonces…
        </div>
      ) : orderedItems.length === 0 ? (
        <SpotlightCard as="section" className="p-10 text-center">
          <p className="text-base font-medium text-fg-strong">Aucune annonce pour le moment.</p>
          <p className="mt-1 text-sm text-fg-muted">
            Les prochaines mises à jour et informations apparaîtront ici en temps réel.
          </p>
        </SpotlightCard>
      ) : (
        <div className="space-y-4">
          {orderedItems.map((item) => (
            <SpotlightCard key={item.id} as="article" className="p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {item.pinned && (
                    <span className="hub-chip-solid">
                      <Pin className="h-3 w-3" />
                      Épinglée
                    </span>
                  )}
                  <span className="hub-chip">{item.category}</span>
                  <span className="font-mono text-[11px] text-fg-subtle">
                    {formatAnnouncementDate(item.createdAt)}
                  </span>
                </div>

                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Modifier"
                      aria-label="Modifier l’annonce"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Supprimer"
                      aria-label="Supprimer l’annonce"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <h2 className="mt-3 text-xl font-semibold tracking-tight text-fg-strong">
                {item.title}
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg-muted">
                {item.content}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="font-mono text-[11px] text-fg-subtle">
                  {item.authorName || 'Hub TechGenie'}
                </span>
                {item.linkUrl && isSafeHttpsUrl(item.linkUrl) && (
                  <a
                    href={item.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-arrow inline-flex items-center gap-1.5 rounded-full border border-line-strong px-4 py-1.5 text-xs font-medium text-fg-strong transition-colors hover:bg-fg/[0.06]"
                  >
                    En savoir plus
                    <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </SpotlightCard>
          ))}
        </div>
      )}

      {/* Admin Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier l’annonce' : 'Nouvelle annonce'}
        subtitle="Visible immédiatement par tous les visiteurs."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="hub-label">Titre *</label>
            <input
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Atelier initiation API samedi"
              className="hub-input"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Catégorie</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="hub-select"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-line-strong bg-ink-raised accent-fg-strong"
                />
                Épingler en haut
              </label>
            </div>
          </div>

          <div>
            <label className="hub-label">Contenu *</label>
            <textarea
              required
              rows={4}
              maxLength={4000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Détails de l’annonce…"
              className="hub-input resize-none"
            />
          </div>

          <div>
            <label className="hub-label">Lien externe optionnel (https://)</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="hub-input font-mono text-xs"
            />
          </div>

          {formError && (
            <p className="rounded-xl border border-line-strong bg-surface-deep px-3 py-2 text-xs text-fg">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="hub-btn-primary">
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Publier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
