import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowUpRight,
  Edit3,
  FileJson,
  Megaphone,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Announcement, AnnouncementCategory, VisibilityStatus } from '../types';
import { Modal } from './Modal';
import { db } from '../services/firebase';
import { useHub } from '../context/HubContext';
import { useAnnouncements } from '../hooks/useAnnouncements';
import { RevealOnScroll } from './RevealOnScroll';
import {
  MAX_THUMB_BYTES,
  compressImageToDataUrl,
  estimateDataUrlBytes,
  isSafeHttpsUrl,
  isSafeThumbnailValue,
  resolveThumbnailSrc,
  toDirectImageUrl,
} from '../utils/imageUpload';
import { AnnouncementReadModal } from './announcements/AnnouncementReadModal';
import { AnnouncementsHeroCarousel } from './announcements/AnnouncementsHeroCarousel';
import { AnnouncementsRecentGrid } from './announcements/AnnouncementsRecentGrid';
import { AnnouncementsMarquee } from './announcements/AnnouncementsMarquee';
import {
  AnnouncementVisual,
  formatFullDate,
  getDateParts,
  getExcerpt,
} from './announcements/helpers';

const ADMIN_EMAIL = 'dda060060@gmail.com';
const CATEGORIES: AnnouncementCategory[] = ['Info', 'Mise à jour', 'Cours', 'Événement'];
const PAGE_SIZE = 6;

function slugifyTitle(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

interface AnnouncementImportEntry {
  docId: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  authorName: string;
  linkUrl: string;
  thumbnailUrl: string;
  pinned: boolean;
}

interface AnnouncementImportPreview {
  fileName: string;
  newEntries: AnnouncementImportEntry[];
  existingCount: number;
  invalidCount: number;
  skippedLocalImageCount: number;
}

export const AnnouncementsModule: React.FC = () => {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const { announcements: items, loading, error: loadError } = useAnnouncements();
  const [actionError, setActionError] = useState<string | null>(null);
  const error = actionError ?? loadError;

  // Timeline filter, pagination & sticky date state
  const [activeCategory, setActiveCategory] = useState<'Tout' | AnnouncementCategory>('Tout');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [activeDateId, setActiveDateId] = useState<string | null>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Reader modal state
  const [readingItem, setReadingItem] = useState<Announcement | null>(null);

  // Admin create/edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('Info');
  const [linkUrl, setLinkUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [visibilityValue, setVisibilityValue] = useState<VisibilityStatus>('published');

  // Admin JSON import state
  const manifestInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<AnnouncementImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // Admin thumbnail upload state
  const [thumbMode, setThumbMode] = useState<'upload' | 'url'>('upload');
  const [thumbDataUrl, setThumbDataUrl] = useState('');
  const [thumbUrlInput, setThumbUrlInput] = useState('');
  const [thumbInfo, setThumbInfo] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Featured items for Hero Carousel (pinned first, max 4)
  const featuredItems = useMemo(() => {
    const pinnedList = items.filter((it) => it.pinned);
    return (pinnedList.length > 0 ? pinnedList : items).slice(0, 4);
  }, [items]);

  // Compact Bento latest items (up to 4)
  const bentoItems = useMemo(() => items.slice(0, 4), [items]);

  // Filtered chronological timeline items
  const filteredTimeline = useMemo(() => {
    const ordered = [...items].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    if (activeCategory === 'Tout') return ordered;
    return ordered.filter((it) => it.category === activeCategory);
  }, [items, activeCategory]);

  // Reset pagination when filter changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeCategory]);

  const paginatedTimeline = useMemo(
    () => filteredTimeline.slice(0, visibleCount),
    [filteredTimeline, visibleCount]
  );
  const remainingCount = Math.max(0, filteredTimeline.length - paginatedTimeline.length);

  // IntersectionObserver for sticky giant active date
  useEffect(() => {
    if (paginatedTimeline.length === 0) {
      setActiveDateId(null);
      return;
    }
    if (!activeDateId || !paginatedTimeline.some((i) => i.id === activeDateId)) {
      setActiveDateId(paginatedTimeline[0].id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          const id = visible[0].target.getAttribute('data-ann-id');
          if (id) setActiveDateId(id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: 0.1 }
    );

    cardRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [paginatedTimeline]);

  // Close admin modal on Escape
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen, saving]);

  const activeTimelineItem =
    paginatedTimeline.find((i) => i.id === activeDateId) ?? paginatedTimeline[0] ?? null;
  const stickyDateParts = getDateParts(activeTimelineItem?.createdAt);

  // Admin handlers
  const openNew = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setCategory('Info');
    setLinkUrl('');
    setPinned(false);
    setVisibilityValue('published');
    setThumbMode('upload');
    setThumbDataUrl('');
    setThumbUrlInput('');
    setThumbInfo(null);
    setThumbError(null);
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
    setVisibilityValue(item.visibility === 'draft' ? 'draft' : 'published');
    const existingThumb = item.thumbnailUrl?.trim() ?? '';
    if (existingThumb.startsWith('data:image/')) {
      setThumbMode('upload');
      setThumbDataUrl(existingThumb);
      setThumbUrlInput('');
      const kb = Math.round(estimateDataUrlBytes(existingThumb) / 1024);
      setThumbInfo(`Image enregistrée (~${kb} Ko)`);
    } else {
      setThumbMode(existingThumb ? 'url' : 'upload');
      setThumbDataUrl('');
      setThumbUrlInput(existingThumb);
      setThumbInfo(null);
    }
    setThumbError(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setThumbError('Format non supporté. Utilisez PNG, JPEG ou WebP.');
      return;
    }
    setCompressing(true);
    setThumbError(null);
    setThumbInfo(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const bytes = estimateDataUrlBytes(dataUrl);
      if (bytes > MAX_THUMB_BYTES || dataUrl.length > 350000) {
        setThumbError(
          `Image trop lourde après compression (${Math.round(bytes / 1024)} Ko). Limite ~250 Ko.`
        );
        return;
      }
      setThumbDataUrl(dataUrl);
      setThumbInfo(`Image prête (${Math.round(bytes / 1024)} Ko)`);
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : 'Erreur lors de la compression.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !isAdmin) return;
    if (!title.trim() || !content.trim()) {
      setFormError('Le titre et le contenu sont requis.');
      return;
    }
    if (linkUrl.trim() && !isSafeHttpsUrl(linkUrl)) {
      setFormError('Le lien optionnel doit commencer par https://');
      return;
    }

    const finalThumb =
      thumbMode === 'upload'
        ? thumbDataUrl.trim()
        : thumbUrlInput.trim()
          ? toDirectImageUrl(thumbUrlInput)
          : '';

    if (finalThumb && !isSafeThumbnailValue(finalThumb)) {
      setFormError("L'image ou l'URL de miniature est invalide (https:// ou image compressée).");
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
        thumbnailUrl: finalThumb,
        pinned,
        visibility: visibilityValue,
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
      if (readingItem?.id === id) setReadingItem(null);
      setActionError(null);
    } catch {
      setActionError('Suppression impossible.');
    }
  };

  const handleToggleVisibility = async (item: Announcement) => {
    if (!db || !isAdmin) return;
    const nextVis: VisibilityStatus = item.visibility === 'published' ? 'draft' : 'published';
    try {
      await updateDoc(doc(db, 'announcements', item.id), {
        visibility: nextVis,
        updatedAt: serverTimestamp(),
      });
      setActionError(null);
    } catch {
      setActionError('Impossible de modifier la visibilité de l’annonce.');
    }
  };

  const handleManifestFile = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setImportMessage(null);
    setActionError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const rawItems = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object'
          ? [parsed]
          : null;
      if (!rawItems) {
        setActionError('Format JSON invalide : objet annonce ou tableau attendu.');
        return;
      }

      const existingIds = new Set(items.map((it) => it.id));
      const existingTitles = new Set(items.map((it) => slugifyTitle(it.title)));
      const newEntries: AnnouncementImportEntry[] = [];
      let existingCount = 0;
      let invalidCount = 0;
      let skippedLocalImageCount = 0;

      for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object') {
          invalidCount += 1;
          continue;
        }
        const obj = raw as Record<string, unknown>;
        const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
        const rawContent = typeof obj.content === 'string' ? obj.content.trim() : '';
        const rawCat = typeof obj.category === 'string' ? obj.category.trim() : '';
        if (!rawTitle || !rawContent || !CATEGORIES.includes(rawCat as AnnouncementCategory)) {
          invalidCount += 1;
          continue;
        }

        const slug = slugifyTitle(rawTitle) || `annonce-${Date.now()}`;
        const docId = `import-${slug}`;
        if (existingIds.has(docId) || existingTitles.has(slug)) {
          existingCount += 1;
          continue;
        }
        existingIds.add(docId);
        existingTitles.add(slug);

        let thumb = '';
        if (typeof obj.thumbnailUrl === 'string' && obj.thumbnailUrl.trim()) {
          const t = obj.thumbnailUrl.trim();
          if (isSafeThumbnailValue(t)) {
            thumb = t;
          } else {
            skippedLocalImageCount += 1;
          }
        }

        newEntries.push({
          docId,
          title: rawTitle.slice(0, 160),
          content: rawContent.slice(0, 4000),
          category: rawCat as AnnouncementCategory,
          authorName:
            typeof obj.authorName === 'string' && obj.authorName.trim()
              ? obj.authorName.trim().slice(0, 80)
              : 'Hub TechGenie',
          linkUrl:
            typeof obj.linkUrl === 'string' && isSafeHttpsUrl(obj.linkUrl)
              ? obj.linkUrl.trim().slice(0, 500)
              : '',
          thumbnailUrl: thumb,
          pinned: Boolean(obj.pinned),
        });
      }

      setImportPreview({
        fileName: file.name,
        newEntries,
        existingCount,
        invalidCount,
        skippedLocalImageCount,
      });
    } catch {
      setActionError('Impossible de lire ce fichier JSON.');
    }
  };

  const confirmManifestImport = async () => {
    if (!db || !isAdmin || !importPreview || importPreview.newEntries.length === 0) return;
    setImporting(true);
    setActionError(null);
    let created = 0;
    try {
      for (const entry of importPreview.newEntries) {
        const { docId, ...fields } = entry;
        await setDoc(doc(db, 'announcements', docId), {
          ...fields,
          visibility: 'draft',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created += 1;
      }
      const imgNote =
        importPreview.skippedLocalImageCount > 0
          ? ' Chemin image local ignoré : ajoutez la miniature .webp depuis Modifier.'
          : '';
      setImportMessage(
        `${created} annonce(s) importée(s) en brouillon (${importPreview.existingCount} déjà présente(s) ignorée(s)).${imgNote}`
      );
      setImportPreview(null);
    } catch {
      setActionError('Erreur pendant l’import JSON. Vérifiez vos droits administrateur.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-8 animate-appear">
      {/* Compact Page Header */}
      <header className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-widest text-fg-subtle">
            Actualités en direct
          </p>
          <h1 className="font-display mt-1.5 flex items-center gap-2.5 text-2xl font-extrabold tracking-[-0.03em] text-fg-strong sm:text-3xl">
            <Megaphone className="h-5 w-5 shrink-0 text-fg-strong" />
            Annonces
          </h1>
          <p className="mt-1 max-w-[56ch] text-xs text-fg-muted sm:text-sm">
            Informations officielles, mises à jour et événements de Hub TechGenie &amp; Projet Génie Électrique.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={manifestInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleManifestFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => manifestInputRef.current?.click()}
              className="hub-btn-secondary px-4 py-2 text-xs"
            >
              <FileJson className="h-4 w-4" />
              Importer JSON
            </button>
            <button type="button" onClick={openNew} className="hub-btn-blue px-4 py-2 text-xs">
              <Plus className="h-4 w-4" />
              Nouvelle annonce
            </button>
          </div>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {importMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-fg-strong">
          <span>{importMessage}</span>
          <button
            type="button"
            onClick={() => setImportMessage(null)}
            className="rounded-full p-1 text-fg-muted hover:text-fg-strong"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="hub-card p-10 text-center font-mono text-xs uppercase tracking-widest text-fg-subtle">
          Chargement des annonces…
        </div>
      ) : items.length === 0 ? (
        <section className="hub-card p-10 text-center">
          <p className="text-base font-medium text-fg-strong">Aucune annonce pour le moment.</p>
          <p className="mt-1 text-sm text-fg-muted">
            Les prochaines mises à jour et informations apparaîtront ici en temps réel.
          </p>
        </section>
      ) : (
        <>
          {/* A. Compact Hero Carousel "À la une" */}
          <AnnouncementsHeroCarousel
            items={featuredItems}
            paused={Boolean(readingItem) || modalOpen}
            isAdmin={isAdmin}
            onRead={setReadingItem}
            onEdit={openEdit}
            onDelete={(id) => void handleDelete(id)}
          />

          {/* B. Compact Bento Grid "Dernières publications" */}
          {bentoItems.length >= 2 && (
            <RevealOnScroll>
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
                  Dernières publications
                </h2>
                <AnnouncementsRecentGrid
                  items={bentoItems}
                  variant="bento"
                  onRead={setReadingItem}
                />
              </section>
            </RevealOnScroll>
          )}

          {/* C. Compact Chronological Timeline with Pagination (6 at a time) */}
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-bold tracking-tight text-fg-strong">
                Toutes les annonces ({filteredTimeline.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(['Tout', ...CATEGORIES] as const).map((cat) => {
                  const active = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-brand-blue text-white'
                          : 'bg-black/[0.05] text-fg-muted hover:bg-black/[0.09] hover:text-fg-strong dark:bg-white/[0.06] dark:hover:bg-white/[0.11]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {paginatedTimeline.length === 0 ? (
              <div className="hub-card p-8 text-center text-sm text-fg-muted">
                Aucune annonce dans cette catégorie.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                {/* Sticky Giant Date (Desktop) */}
                <aside className="hidden lg:sticky lg:top-24 lg:col-span-3 lg:block">
                  <div
                    key={activeTimelineItem?.id ?? 'empty'}
                    className="space-y-1 animate-date-flip"
                  >
                    <p className="font-display text-6xl font-black leading-none tracking-tighter text-fg-strong tabular-nums">
                      {stickyDateParts.day}
                    </p>
                    <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
                      {stickyDateParts.monthYear}
                    </p>
                    <p className="pt-1 font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                      {activeCategory === 'Tout' ? 'Toutes catégories' : activeCategory}
                    </p>
                  </div>
                </aside>

                {/* Right Column: Compact Horizontal Cards */}
                <div className="space-y-2.5 lg:col-span-9">
                  {paginatedTimeline.map((item) => {
                    const src = resolveThumbnailSrc(item.thumbnailUrl);
                    return (
                      <article
                        key={item.id}
                        data-ann-id={item.id}
                        ref={(el) => {
                          if (el) cardRefs.current.set(item.id, el);
                          else cardRefs.current.delete(item.id);
                        }}
                        className="hub-card group overflow-hidden transition-colors hover:border-line-strong"
                      >
                        <div className="flex items-start gap-3 p-3 sm:gap-4 sm:p-4">
                          <button
                            type="button"
                            onClick={() => setReadingItem(item)}
                            className="flex min-w-0 flex-1 flex-col gap-1.5 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={item.pinned ? 'hub-chip-blue' : 'hub-chip'}>
                                {item.category}
                              </span>
                              {isAdmin && item.visibility !== 'published' && (
                                <span className="hub-chip text-[10px] font-semibold uppercase tracking-wider">
                                  {item.visibility === 'draft' ? 'BROUILLON' : 'SANS STATUT'}
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-fg-subtle">
                                {formatFullDate(item.createdAt)}
                              </span>
                            </div>
                            <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug tracking-tight text-fg-strong transition-colors group-hover:text-brand-blue sm:text-base">
                              {item.title}
                            </h3>
                            <p className="line-clamp-1 text-xs text-fg-muted">
                              {getExcerpt(item.content, 110)}
                            </p>
                            <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] font-medium text-brand-blue">
                              Lire
                              <ArrowUpRight className="h-3 w-3" />
                            </span>
                          </button>

                          {src && (
                            <button
                              type="button"
                              onClick={() => setReadingItem(item)}
                              className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#101012] sm:w-28"
                            >
                              <AnnouncementVisual
                                src={src}
                                alt={item.title}
                                category={item.category}
                                imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
                              />
                            </button>
                          )}
                        </div>

                        {isAdmin && (
                          <div className="flex items-center justify-end gap-1 border-t border-line px-3 py-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleVisibility(item)}
                              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
                            >
                              {item.visibility === 'published' ? 'Passer en brouillon' : 'Publier'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-fg-muted transition-colors hover:bg-fg/[0.06] hover:text-fg-strong"
                            >
                              <Edit3 className="h-3 w-3" />
                              Modifier
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(item.id)}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-fg-muted transition-colors hover:bg-fg/[0.06] hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" />
                              Supprimer
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}

                  {remainingCount > 0 && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        className="hub-btn-secondary px-5 py-2 text-xs"
                      >
                        Voir plus d’annonces ({remainingCount} restante
                        {remainingCount > 1 ? 's' : ''})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* D. Showcase Marquee Gallery "En images" */}
          {items.filter((i) => Boolean(resolveThumbnailSrc(i.thumbnailUrl))).length >= 2 && (
            <section className="overflow-hidden pt-1">
              <AnnouncementsMarquee items={items} variant="showcase" onRead={setReadingItem} />
            </section>
          )}
        </>
      )}

      {/* Portal Full Reader Modal */}
      <AnnouncementReadModal item={readingItem} onClose={() => setReadingItem(null)} />

      {/* Admin Create / Edit Modal (Portal so never clipped under Navbar) */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget && !saving) setModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editing ? 'Modifier l’annonce' : 'Nouvelle annonce'}
              className="relative max-h-[88vh] w-full max-w-[600px] overflow-y-auto rounded-[20px] border border-black/10 bg-[#FBF9F5] p-6 shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-7"
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="Fermer"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white text-fg-muted transition-colors hover:text-fg-strong dark:border-white/10 dark:bg-[#222226]"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mb-5 space-y-1 text-center">
                <h3 className="font-display text-xl font-medium tracking-tight text-fg-strong">
                  {editing ? 'Modifier l’annonce' : 'Nouvelle annonce'}
                </h3>
                <p className="text-xs text-fg-muted">
                  Visible immédiatement par tous les visiteurs.
                </p>
              </div>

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
                        className="h-4 w-4 rounded border-line-strong bg-ink-raised accent-brand-blue"
                      />
                      Mettre à la une (carrousel)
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
                  <label className="hub-label">Visibilité</label>
                  <select
                    value={visibilityValue}
                    onChange={(e) => setVisibilityValue(e.target.value as VisibilityStatus)}
                    className="hub-select"
                  >
                    <option value="published">Publiée (visible par tous)</option>
                    <option value="draft">Brouillon (admin uniquement)</option>
                  </select>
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

                {/* Dual-mode Thumbnail Selector */}
                <div className="space-y-3 rounded-2xl border border-line bg-black/[0.02] p-4 dark:bg-white/[0.02]">
                  <div className="flex flex-col items-center gap-2.5 text-center">
                    <span className="hub-label mb-0">Image d’illustration (optionnelle)</span>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setThumbMode('upload');
                          setThumbError(null);
                        }}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                          thumbMode === 'upload'
                            ? 'bg-brand-blue text-white'
                            : 'bg-black/[0.05] text-fg-muted hover:bg-black/[0.09] hover:text-fg-strong dark:bg-white/[0.06] dark:hover:bg-white/[0.11]'
                        }`}
                      >
                        Importer une image
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setThumbMode('url');
                          setThumbError(null);
                        }}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                          thumbMode === 'url'
                            ? 'bg-brand-blue text-white'
                            : 'bg-black/[0.05] text-fg-muted hover:bg-black/[0.09] hover:text-fg-strong dark:bg-white/[0.06] dark:hover:bg-white/[0.11]'
                        }`}
                      >
                        Lien URL / Drive
                      </button>
                    </div>
                  </div>

                  {thumbMode === 'upload' ? (
                    <div className="space-y-2.5">
                      {thumbDataUrl ? (
                        <div className="relative h-[160px] w-full overflow-hidden rounded-xl border border-line bg-[#111113]">
                          <img
                            src={thumbDataUrl}
                            alt="Aperçu"
                            className="h-full w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setThumbDataUrl('');
                              setThumbInfo(null);
                              setThumbError(null);
                            }}
                            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[10px] text-white hover:bg-black"
                          >
                            <X className="h-3 w-3" />
                            Retirer l’image
                          </button>
                        </div>
                      ) : (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                          }}
                          onDragLeave={() => setDragging(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragging(false);
                            void handleImageFile(e.dataTransfer.files?.[0]);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
                            dragging
                              ? 'border-fg-strong bg-fg/[0.06]'
                              : 'border-line-strong bg-ink-raised hover:border-fg/40'
                          }`}
                        >
                          <Upload className="h-5 w-5 text-fg-muted" />
                          <p className="text-xs text-fg">
                            {compressing
                              ? 'Compression en cours…'
                              : 'Cliquez ou glissez une image (PNG, JPEG, WebP)'}
                          </p>
                          <p className="font-mono text-[10px] text-fg-subtle">
                            Redimensionnée auto en max 800px WebP
                          </p>
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          void handleImageFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      {thumbInfo && <p className="font-mono text-[10px] text-fg-muted">{thumbInfo}</p>}
                      {thumbError && <p className="text-xs font-medium text-danger">{thumbError}</p>}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="url"
                        value={thumbUrlInput}
                        onChange={(e) => setThumbUrlInput(e.target.value)}
                        placeholder="https://drive.google.com/file/d/..."
                        className="hub-input font-mono text-xs"
                      />
                      {thumbUrlInput && (
                        <button
                          type="button"
                          onClick={() => setThumbUrlInput('')}
                          className="text-[11px] text-fg-muted hover:text-fg-strong"
                        >
                          Retirer l’image
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {formError && (
                  <p className="rounded-xl border border-line-strong bg-surface-deep px-3 py-2 text-xs text-danger">
                    {formError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="hub-btn-secondary"
                  >
                    Annuler
                  </button>
                  <button type="submit" disabled={saving || compressing} className="hub-btn-blue">
                    {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Publier'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Admin JSON Import Preview Modal */}
      {isAdmin && (
        <Modal
          open={Boolean(importPreview)}
          onClose={() => {
            if (!importing) setImportPreview(null);
          }}
          title="Importer une annonce JSON"
          maxWidthClass="max-w-lg"
        >
          {importPreview && (
            <div className="space-y-4">
              <p className="font-mono text-xs text-fg-subtle">{importPreview.fileName}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-line bg-surface-deep p-3">
                  <p className="font-display text-2xl font-bold text-fg-strong">
                    {importPreview.newEntries.length}
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                    Nouveaux
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface-deep p-3">
                  <p className="font-display text-2xl font-bold text-fg-strong">
                    {importPreview.existingCount}
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                    Déjà présents
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface-deep p-3">
                  <p className="font-display text-2xl font-bold text-fg-strong">
                    {importPreview.invalidCount}
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                    Invalides
                  </p>
                </div>
              </div>
              {importPreview.skippedLocalImageCount > 0 && (
                <p className="rounded-xl border border-line-strong bg-surface-deep px-3 py-2 text-xs text-fg">
                  Chemin d’image local détecté ({importPreview.skippedLocalImageCount}) : ignoré à
                  l’import. Ajoutez la miniature <code>.webp</code> depuis la modale d’édition.
                </p>
              )}
              <p className="text-xs leading-relaxed text-fg-muted">
                Les nouvelles annonces seront enregistrées en mode <strong>Brouillon</strong>{' '}
                (invisibles aux visiteurs jusqu’à validation manuelle).
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => setImportPreview(null)}
                  className="hub-btn-secondary"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={importing || importPreview.newEntries.length === 0}
                  onClick={() => void confirmManifestImport()}
                  className="hub-btn-blue"
                >
                  {importing
                    ? 'Importation…'
                    : `Importer ${importPreview.newEntries.length} en brouillon`}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
