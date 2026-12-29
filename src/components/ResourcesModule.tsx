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
import {
  ArrowDownToLine,
  Edit3,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import { ResourceCategory, ResourceItem } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { SpotlightCard } from './SpotlightCard';

const ADMIN_EMAIL = 'dda060060@gmail.com';
const CATEGORIES: ResourceCategory[] = [
  'Cours PDF',
  'Projet électronique',
  'Vidéo / Tuto',
  'Image / Schéma',
];

function isSafeHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return false;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Extract YouTube video ID from watch, youtu.be, shorts, or embed URLs */
function getYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id || null;
    }
    if (host.includes('youtube.com')) {
      if (parsed.searchParams.get('v')) return parsed.searchParams.get('v');
      const parts = parsed.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (idx !== -1 && parts[idx + 1]) return parts[idx + 1];
    }
  } catch {
    return null;
  }
  return null;
}

/** Convert standard Google Drive sharing URLs into direct download links when possible */
function toDirectDownloadUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes('drive.google.com')) {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (fileMatch && fileMatch[1]) {
        return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
      }
      const idParam = parsed.searchParams.get('id');
      if (idParam) {
        return `https://drive.google.com/uc?export=download&id=${idParam}`;
      }
    }
  } catch {
    // keep raw url
  }
  return raw;
}

function getCategoryIcon(cat: ResourceCategory) {
  switch (cat) {
    case 'Cours PDF':
      return FileText;
    case 'Projet électronique':
      return FolderOpen;
    case 'Vidéo / Tuto':
      return Video;
    case 'Image / Schéma':
      return ImageIcon;
  }
}

export const ResourcesModule: React.FC = () => {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const [items, setItems] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<ResourceCategory | 'Tout'>('Tout');

  // Video player modal state
  const [playingVideo, setPlayingVideo] = useState<{ title: string; ytId: string } | null>(null);

  // Admin create / edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Cours PDF');
  const [fileUrl, setFileUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [tagsText, setTagsText] = useState('');

  // Public real-time Firestore subscription
  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'resources'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ResourceItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ResourceItem, 'id'>),
        }));
        setItems(rows);
        setLoading(false);
        setError(null);
      },
      () => {
        setError('Impossible de charger les ressources pour le moment.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (activeCategory !== 'Tout' && it.category !== activeCategory) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, search, activeCategory]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setCategory('Cours PDF');
    setFileUrl('');
    setThumbnailUrl('');
    setTagsText('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: ResourceItem) => {
    setEditing(item);
    setTitle(item.title);
    setDescription(item.description);
    setCategory(item.category);
    setFileUrl(item.fileUrl);
    setThumbnailUrl(item.thumbnailUrl ?? '');
    setTagsText((item.tags ?? []).join(', '));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !isAdmin) return;
    if (!title.trim() || !description.trim()) {
      setFormError('Le titre et la description sont requis.');
      return;
    }
    if (!isSafeHttpsUrl(fileUrl)) {
      setFormError('Le lien du fichier doit être une adresse https:// valide.');
      return;
    }
    if (thumbnailUrl.trim() && !isSafeHttpsUrl(thumbnailUrl)) {
      setFormError('La miniature optionnelle doit commencer par https://');
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        fileUrl: fileUrl.trim(),
        thumbnailUrl: thumbnailUrl.trim(),
        tags,
      };
      if (editing) {
        await updateDoc(doc(db, 'resources', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'resources'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch {
      setFormError('Impossible d’enregistrer la ressource. Vérifiez vos droits.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!db || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'resources', id));
    } catch {
      setError('Suppression impossible.');
    }
  };

  return (
    <div className="space-y-8 animate-appear">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-widest text-fg-subtle">
            Bibliothèque publique
          </p>
          <h1 className="font-display mt-2 text-3xl font-extrabold tracking-[-0.03em] text-fg-strong">
            Ressources
          </h1>
          <p className="mt-2 max-w-[56ch] text-sm text-fg-muted">
            Cours PDF, projets électroniques, tutoriels vidéo et schémas techniques partagés par
            Hub TechGenie.
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openNew} className="hub-btn-primary shrink-0">
            <Plus className="h-4 w-4" />
            Ajouter une ressource
          </button>
        )}
      </header>

      {/* Search & Category Pills */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un cours, un tag (Solaire, Arduino…)"
            className="hub-input rounded-full pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['Tout', ...CATEGORIES] as const).map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-fg-strong bg-fg-strong text-ink'
                    : 'border-line bg-surface-deep text-fg-muted hover:text-fg-strong'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-fg">
          {error}
        </div>
      )}

      {/* Catalog Grid */}
      {loading ? (
        <div className="hub-card p-10 text-center font-mono text-xs uppercase tracking-widest text-fg-subtle">
          Chargement des ressources…
        </div>
      ) : filtered.length === 0 ? (
        <SpotlightCard as="section" className="p-10 text-center">
          <p className="text-base font-medium text-fg-strong">
            Aucune ressource publiée pour le moment.
          </p>
          <p className="mt-1 text-sm text-fg-muted">
            {items.length > 0
              ? 'Essayez un autre mot-clé ou une autre catégorie.'
              : 'Les prochains cours PDF, schémas et tutoriels vidéo apparaîtront ici.'}
          </p>
        </SpotlightCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const ytId = item.category === 'Vidéo / Tuto' ? getYouTubeId(item.fileUrl) : null;
            const autoThumb =
              item.thumbnailUrl && isSafeHttpsUrl(item.thumbnailUrl)
                ? item.thumbnailUrl
                : ytId
                  ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
                  : null;
            const downloadUrl = toDirectDownloadUrl(item.fileUrl);

            return (
              <SpotlightCard
                key={item.id}
                as="article"
                className="group flex flex-col justify-between overflow-hidden p-4"
              >
                <div>
                  {/* 16:9 Thumbnail / Monochrome Technical Cover */}
                  <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-deep">
                    {autoThumb ? (
                      <img
                        src={autoThumb}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-koda-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-fg-subtle">
                        <Icon className="h-7 w-7 opacity-60" />
                        <span className="font-mono text-[10px] uppercase tracking-widest">
                          {item.category}
                        </span>
                      </div>
                    )}
                    <span className="hub-chip absolute left-2.5 top-2.5 bg-ink/85 backdrop-blur-sm">
                      {item.category}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-2 text-base font-semibold tracking-tight text-fg-strong">
                      {item.title}
                    </h2>
                    {isAdmin && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                          title="Modifier"
                          aria-label="Modifier la ressource"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                          title="Supprimer"
                          aria-label="Supprimer la ressource"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-fg-muted">
                    {item.description}
                  </p>

                  {item.tags && item.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="hub-chip text-[10px]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Primary Action */}
                <div className="mt-5 border-t border-line pt-4">
                  {ytId ? (
                    <button
                      type="button"
                      onClick={() => setPlayingVideo({ title: item.title, ytId })}
                      className="hub-btn-primary w-full py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Regarder
                    </button>
                  ) : (
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hub-btn-primary w-full py-2 text-xs"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Télécharger / Ouvrir
                    </a>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {/* Embedded YouTube Player Modal */}
      <Modal
        open={Boolean(playingVideo)}
        onClose={() => setPlayingVideo(null)}
        title={playingVideo?.title ?? 'Vidéo'}
        maxWidthClass="max-w-3xl"
      >
        {playingVideo && (
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-line bg-ink">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${playingVideo.ytId}?autoplay=1&rel=0`}
              title={playingVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
        )}
      </Modal>

      {/* Admin Create / Edit Resource Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier la ressource' : 'Ajouter une ressource'}
        subtitle="Visible publiquement dans la bibliothèque."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="hub-label">Titre *</label>
            <input
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Cours GRAFCET & API (PDF)"
              className="hub-input"
            />
          </div>

          <div>
            <label className="hub-label">Catégorie</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ResourceCategory)}
              className="hub-select"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="hub-label">Description *</label>
            <textarea
              required
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contenu du document, prérequis ou résumé du projet…"
              className="hub-input resize-none"
            />
          </div>

          <div>
            <label className="hub-label">Lien du fichier / vidéo (https://) *</label>
            <input
              type="url"
              required
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://drive.google.com/... ou https://youtube.com/..."
              className="hub-input font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Miniature optionnelle (https://)</label>
              <input
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://..."
                className="hub-input font-mono text-xs"
              />
            </div>
            <div>
              <label className="hub-label">Tags (séparés par des virgules)</label>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Solaire, Arduino, API"
                className="hub-input text-xs"
              />
            </div>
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
