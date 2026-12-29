import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ArrowUpRight,
  Edit3,
  Megaphone,
  Pin,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Announcement, AnnouncementCategory } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';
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

const ADMIN_EMAIL = 'dda060060@gmail.com';
const CATEGORIES: AnnouncementCategory[] = ['Info', 'Mise à jour', 'Cours', 'Événement'];

function parseAnnouncementDate(val: Announcement['createdAt']): Date | null {
  if (!val) return null;
  let d: Date | null = null;
  if (typeof val === 'string') d = new Date(val);
  else if (typeof val === 'object' && 'toDate' in val && typeof val.toDate === 'function') {
    d = val.toDate();
  }
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

function formatFullDate(val: Announcement['createdAt']): string {
  const date = parseAnnouncementDate(val);
  if (!date) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function getDateParts(val: Announcement['createdAt']): { day: string; monthYear: string } {
  const date = parseAnnouncementDate(val);
  if (!date) return { day: '—', monthYear: '' };
  const day = String(date.getDate()).padStart(2, '0');
  const monthYear = new Intl.DateTimeFormat('fr-FR', {
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
  return { day, monthYear };
}

function getExcerpt(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trimEnd()}…`;
}

interface AnnouncementVisualProps {
  src: string | null;
  alt: string;
  category: AnnouncementCategory;
  className?: string;
  imgClassName?: string;
  kenBurns?: boolean;
}

/** Image container with clean editorial monochrome fallback on missing/broken image. */
const AnnouncementVisual: React.FC<AnnouncementVisualProps> = ({
  src,
  alt,
  category,
  className = '',
  imgClassName = '',
  kenBurns = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#101012] ${className}`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <span className="font-display relative z-10 select-none text-center text-2xl font-black uppercase tracking-tight text-white/15 sm:text-4xl">
          {category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover object-center ${
        kenBurns ? 'animate-kenburns' : ''
      } ${imgClassName} ${className}`}
    />
  );
};

export const AnnouncementsModule: React.FC = () => {
  const { user } = useHub();
  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hero carousel state
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  // Timeline filter & sticky date state
  const [activeCategory, setActiveCategory] = useState<'Tout' | AnnouncementCategory>('Tout');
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

  // Admin thumbnail upload state
  const [thumbMode, setThumbMode] = useState<'upload' | 'url'>('upload');
  const [thumbDataUrl, setThumbDataUrl] = useState('');
  const [thumbUrlInput, setThumbUrlInput] = useState('');
  const [thumbInfo, setThumbInfo] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Public real-time Firestore subscription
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

  // Featured items for Hero Carousel (pinned first, max 4)
  const featuredItems = useMemo(() => {
    const pinnedList = items.filter((it) => it.pinned);
    return (pinnedList.length > 0 ? pinnedList : items).slice(0, 4);
  }, [items]);

  // Keep heroIdx bounded
  useEffect(() => {
    if (heroIdx >= featuredItems.length) setHeroIdx(0);
  }, [featuredItems.length, heroIdx]);

  // Gentle auto-advance every 6s (paused on hover or modal open)
  useEffect(() => {
    if (featuredItems.length <= 1 || heroPaused || readingItem || modalOpen) return;
    const id = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % featuredItems.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [featuredItems.length, heroPaused, readingItem, modalOpen]);

  // Bento latest items (up to 4)
  const bentoItems = useMemo(() => items.slice(0, 4), [items]);

  // Filtered chronological timeline items
  const filteredTimeline = useMemo(() => {
    const ordered = [...items].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    if (activeCategory === 'Tout') return ordered;
    return ordered.filter((it) => it.category === activeCategory);
  }, [items, activeCategory]);

  // Marquee items (only those with a valid photo, require >= 2)
  const galleryItems = useMemo(
    () => items.filter((it) => Boolean(resolveThumbnailSrc(it.thumbnailUrl))),
    [items]
  );

  // IntersectionObserver for sticky giant active date
  useEffect(() => {
    if (filteredTimeline.length === 0) {
      setActiveDateId(null);
      return;
    }
    if (!activeDateId || !filteredTimeline.some((i) => i.id === activeDateId)) {
      setActiveDateId(filteredTimeline[0].id);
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
  }, [filteredTimeline]);

  // Close modals on Escape
  useEffect(() => {
    if (!readingItem && !modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (readingItem) setReadingItem(null);
        else if (modalOpen && !saving) setModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [readingItem, modalOpen, saving]);

  const activeTimelineItem =
    filteredTimeline.find((i) => i.id === activeDateId) ?? filteredTimeline[0] ?? null;
  const stickyDateParts = getDateParts(activeTimelineItem?.createdAt);

  // Admin handlers
  const openNew = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setCategory('Info');
    setLinkUrl('');
    setPinned(false);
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
    } catch {
      setError('Suppression impossible.');
    }
  };

  const heroItem = featuredItems[heroIdx] ?? null;
  const heroSrc = resolveThumbnailSrc(heroItem?.thumbnailUrl);

  return (
    <div className="space-y-12 animate-appear">
      {/* Page Header */}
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
          <button type="button" onClick={openNew} className="hub-btn-blue shrink-0">
            <Plus className="h-4 w-4" />
            Nouvelle annonce
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="hub-card p-12 text-center font-mono text-xs uppercase tracking-widest text-fg-subtle">
          Chargement des annonces…
        </div>
      ) : items.length === 0 ? (
        <section className="hub-card p-12 text-center">
          <p className="text-base font-medium text-fg-strong">Aucune annonce pour le moment.</p>
          <p className="mt-1 text-sm text-fg-muted">
            Les prochaines mises à jour et informations apparaîtront ici en temps réel.
          </p>
        </section>
      ) : (
        <>
          {/* SECTION A: Hero Carousel "À la une" (Ken Burns + Pill Tabs) */}
          {heroItem && (
            <section
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="relative overflow-hidden rounded-[24px] border border-line bg-[#0B0B0D]"
            >
              <div className="relative h-[380px] w-full sm:h-[440px]">
                <div key={heroItem.id} className="absolute inset-0">
                  <AnnouncementVisual
                    src={heroSrc}
                    alt={heroItem.title}
                    category={heroItem.category}
                    kenBurns={Boolean(heroSrc)}
                  />
                </div>

                {/* Dark readability scrim over image */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

                {/* Top-right Admin quick actions */}
                {isAdmin && (
                  <div className="absolute right-4 top-4 z-20 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(heroItem)}
                      className="rounded-full bg-black/55 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
                      title="Modifier"
                      aria-label="Modifier l’annonce à la une"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(heroItem.id)}
                      className="rounded-full bg-black/55 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
                      title="Supprimer"
                      aria-label="Supprimer l’annonce à la une"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Bottom-left Hero Content */}
                <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end gap-4 p-6 sm:p-8">
                  <div key={heroItem.id} className="max-w-2xl space-y-2.5 animate-hero-text-in">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="hub-chip-blue">{heroItem.category}</span>
                      {heroItem.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-white backdrop-blur-sm">
                          <Pin className="h-2.5 w-2.5" />
                          À la une
                        </span>
                      )}
                      <span className="font-mono text-xs text-white/80">
                        {formatFullDate(heroItem.createdAt)}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                      {heroItem.title}
                    </h2>

                    <p className="line-clamp-2 text-sm leading-relaxed text-white/80 sm:text-base">
                      {getExcerpt(heroItem.content, 160)}
                    </p>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setReadingItem(heroItem)}
                        className="hub-btn-blue px-5 py-2 text-xs sm:text-sm"
                      >
                        Lire l’annonce
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Pill Tabs Strip */}
                  {featuredItems.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pt-2 pb-0.5">
                      {featuredItems.map((it, idx) => {
                        const active = idx === heroIdx;
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => setHeroIdx(idx)}
                            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium backdrop-blur-sm transition-colors ${
                              active
                                ? 'bg-brand-blue text-white'
                                : 'bg-white/12 text-white/80 hover:bg-white/22 hover:text-white'
                            }`}
                          >
                            <span className="max-w-[180px] truncate block">{it.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* SECTION B: Asymmetric Magazine Bento Grid "Dernières publications" */}
          {bentoItems.length >= 2 && (
            <RevealOnScroll>
              <section className="space-y-4">
                <div className="flex items-end justify-between gap-2">
                  <h2 className="font-display text-xl font-bold tracking-tight text-fg-strong">
                    Dernières publications
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Large Feature Card (Left) */}
                  {bentoItems[0] && (() => {
                    const item = bentoItems[0];
                    const parts = getDateParts(item.createdAt);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setReadingItem(item)}
                        className="group relative min-h-[280px] overflow-hidden rounded-[20px] border border-line bg-[#101012] text-left transition-transform duration-300 hover:-translate-y-0.5 lg:col-span-7 lg:min-h-[380px]"
                      >
                        <AnnouncementVisual
                          src={resolveThumbnailSrc(item.thumbnailUrl)}
                          alt={item.title}
                          category={item.category}
                          imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 p-5 sm:p-6">
                          <div className="flex items-end gap-3.5">
                            <div className="shrink-0 leading-none text-white">
                              <span className="font-display block text-3xl font-extrabold tabular-nums">
                                {parts.day}
                              </span>
                              <span className="mt-1 block font-mono text-[10px] uppercase text-white/75">
                                {parts.monthYear}
                              </span>
                            </div>
                            <div className="min-w-0 space-y-1">
                              <span className="hub-chip-blue">{item.category}</span>
                              <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug text-white sm:text-xl">
                                {item.title}
                              </h3>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })()}

                  {/* Stacked Compact Cards (Right) */}
                  <div className="grid grid-cols-1 gap-4 lg:col-span-5">
                    {bentoItems.slice(1, 4).map((item, idx) => {
                      const parts = getDateParts(item.createdAt);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setReadingItem(item)}
                          style={{ transitionDelay: `${idx * 60}ms` }}
                          className="group relative min-h-[116px] overflow-hidden rounded-[20px] border border-line bg-[#101012] text-left transition-transform duration-300 hover:-translate-y-0.5"
                        >
                          <AnnouncementVisual
                            src={resolveThumbnailSrc(item.thumbnailUrl)}
                            alt={item.title}
                            category={item.category}
                            imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />
                          <div className="absolute inset-x-0 bottom-0 z-10 flex items-end gap-3 p-4">
                            <div className="shrink-0 leading-none text-white">
                              <span className="font-display block text-2xl font-bold tabular-nums">
                                {parts.day}
                              </span>
                              <span className="mt-0.5 block font-mono text-[9px] uppercase text-white/75">
                                {parts.monthYear}
                              </span>
                            </div>
                            <div className="min-w-0 space-y-1">
                              <span className="inline-block rounded-full bg-brand-blue px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                                {item.category}
                              </span>
                              <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                                {item.title}
                              </h3>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </RevealOnScroll>
          )}

          {/* SECTION C: Chronological Timeline "Toutes les annonces" (Sticky Date + Cards) */}
          <section className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-xl font-bold tracking-tight text-fg-strong">
                Toutes les annonces
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(['Tout', ...CATEGORIES] as const).map((cat) => {
                  const active = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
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

            {filteredTimeline.length === 0 ? (
              <div className="hub-card p-8 text-center text-sm text-fg-muted">
                Aucune annonce dans cette catégorie.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                {/* Left Column: Sticky Giant Date (Desktop) */}
                <aside className="hidden lg:sticky lg:top-24 lg:col-span-3 lg:block">
                  <div
                    key={activeTimelineItem?.id ?? 'empty'}
                    className="space-y-1 animate-date-flip"
                  >
                    <p className="font-display text-7xl font-black leading-none tracking-tighter text-fg-strong tabular-nums">
                      {stickyDateParts.day}
                    </p>
                    <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
                      {stickyDateParts.monthYear}
                    </p>
                    <p className="pt-2 font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                      {activeCategory === 'Tout' ? 'Toutes catégories' : activeCategory}
                    </p>
                  </div>
                </aside>

                {/* Right Column: Cards */}
                <div className="space-y-4 lg:col-span-9">
                  {filteredTimeline.map((item) => {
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
                        <div className="flex flex-col sm:flex-row">
                          <button
                            type="button"
                            onClick={() => setReadingItem(item)}
                            className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-5 text-left"
                          >
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={
                                    item.pinned ? 'hub-chip-blue' : 'hub-chip'
                                  }
                                >
                                  {item.category}
                                </span>
                                <span className="font-mono text-[11px] text-fg-subtle">
                                  {formatFullDate(item.createdAt)}
                                </span>
                              </div>
                              <h3 className="font-display text-lg font-bold tracking-tight text-fg-strong transition-colors group-hover:text-brand-blue">
                                {item.title}
                              </h3>
                              <p className="line-clamp-2 text-sm leading-relaxed text-fg-muted">
                                {getExcerpt(item.content, 160)}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-brand-blue">
                              Lire
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </span>
                          </button>

                          {src && (
                            <button
                              type="button"
                              onClick={() => setReadingItem(item)}
                              className="aspect-[16/10] w-full shrink-0 overflow-hidden bg-[#101012] sm:aspect-auto sm:w-48"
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
                          <div className="flex items-center justify-end gap-1 border-t border-line px-4 py-2">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] text-fg-muted transition-colors hover:bg-fg/[0.06] hover:text-fg-strong"
                            >
                              <Edit3 className="h-3 w-3" />
                              Modifier
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(item.id)}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] text-fg-muted transition-colors hover:bg-fg/[0.06] hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" />
                              Supprimer
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* SECTION D: Continuous Marquee Gallery "En images" */}
          {galleryItems.length >= 2 && (
            <section className="space-y-4 overflow-hidden pt-2">
              <h2 className="font-display text-xl font-bold tracking-tight text-fg-strong">
                En images
              </h2>
              <div className="relative overflow-hidden">
                <div className="animate-marquee-x gap-4">
                  {[...galleryItems, ...galleryItems].map((item, idx) => (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      onClick={() => setReadingItem(item)}
                      className="group relative aspect-[16/10] w-[260px] shrink-0 overflow-hidden rounded-2xl border border-line bg-[#101012] sm:w-[320px]"
                    >
                      <AnnouncementVisual
                        src={resolveThumbnailSrc(item.thumbnailUrl)}
                        alt={item.title}
                        category={item.category}
                        imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/20 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        <p className="line-clamp-2 text-left text-xs font-semibold text-white">
                          {item.title}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* Full Reader Modal */}
      {readingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReadingItem(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={readingItem.title}
            className="relative max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-[24px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618]"
          >
            <button
              type="button"
              onClick={() => setReadingItem(null)}
              aria-label="Fermer"
              className="absolute right-4 top-4 z-20 rounded-full bg-black/55 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
            >
              <X className="h-5 w-5" />
            </button>

            {resolveThumbnailSrc(readingItem.thumbnailUrl) && (
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#101012]">
                <AnnouncementVisual
                  src={resolveThumbnailSrc(readingItem.thumbnailUrl)}
                  alt={readingItem.title}
                  category={readingItem.category}
                />
              </div>
            )}

            <div className="space-y-4 p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hub-chip-blue">{readingItem.category}</span>
                {readingItem.pinned && <span className="hub-chip-solid">À la une</span>}
                <span className="font-mono text-xs text-fg-subtle">
                  {formatFullDate(readingItem.createdAt)}
                </span>
              </div>

              <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg-strong sm:text-3xl">
                {readingItem.title}
              </h2>

              <p className="whitespace-pre-line text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                {readingItem.content}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="font-mono text-[11px] text-fg-subtle">
                  {readingItem.authorName || 'Hub TechGenie'}
                </span>
                {readingItem.linkUrl && isSafeHttpsUrl(readingItem.linkUrl) && (
                  <a
                    href={readingItem.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hub-btn-blue px-5 py-2 text-xs"
                  >
                    Ouvrir le lien
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editing ? 'Modifier l’annonce' : 'Nouvelle annonce'}
            className="relative max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-[24px] border border-black/10 bg-[#FBF9F5] p-6 shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-8"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              aria-label="Fermer"
              className="absolute right-4 top-4 rounded-full p-2 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong dark:hover:bg-white/[0.08]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-6 space-y-1 text-center">
              <h3 className="font-display text-xl font-medium tracking-tight text-fg-strong sm:text-2xl">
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
                      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-ink">
                        <img
                          src={thumbDataUrl}
                          alt="Aperçu"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setThumbDataUrl('');
                            setThumbInfo(null);
                            setThumbError(null);
                          }}
                          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[10px] text-white backdrop-blur-sm hover:bg-black/90"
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
        </div>
      )}
    </div>
  );
};
