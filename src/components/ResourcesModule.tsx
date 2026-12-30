import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  addDoc,
} from 'firebase/firestore';
import {
  ArrowDownToLine,
  Cpu,
  Edit3,
  Eye,
  FileJson,
  FileText,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ResourceCategory, ResourceItem, ResourceStatus } from '../types';
import { db, isFirebaseConfigured } from '../services/firebase';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { SpotlightCard } from './SpotlightCard';

const ADMIN_EMAIL = 'dda060060@gmail.com';
const MAX_THUMB_WIDTH = 800;
const MAX_THUMB_BYTES = 250 * 1024; // ~250 KB hard limit for Firestore Spark safety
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

function isValidDataImageUrl(raw: string): boolean {
  return /^data:image\/(webp|jpeg|png);base64,.+/.test(raw) && raw.length <= 350000;
}

function isSafeThumbnailValue(raw: string): boolean {
  const v = raw.trim();
  if (!v) return true;
  return isSafeHttpsUrl(v) || isValidDataImageUrl(v);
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

/** Extract Google Drive file ID if present */
function getGoogleDriveId(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes('drive.google.com')) {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (fileMatch && fileMatch[1]) return fileMatch[1];
      const idParam = parsed.searchParams.get('id');
      if (idParam) return idParam;
    }
  } catch {
    return null;
  }
  return null;
}

/** Convert Google Drive sharing links to direct download URL */
function toDirectDownloadUrl(raw: string): string {
  const id = getGoogleDriveId(raw);
  return id ? `https://drive.google.com/uc?export=download&id=${id}` : raw;
}

/** Extract createdAt timestamp in ms for client-side descending sort */
function getCreatedAtMs(val: ResourceItem['createdAt']): number {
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

/** Build deterministic Firestore document ID for imported Drive resources */
function getManifestDocId(raw: { driveFileId?: string; fileUrl?: string; title?: string }): string {
  const driveId = raw.driveFileId?.trim() || (raw.fileUrl ? getGoogleDriveId(raw.fileUrl) : null);
  if (driveId) return `drive-${driveId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const slug = (raw.title || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `import-${slug || Date.now()}`;
}

interface ManifestImportEntry {
  docId: string;
  title: string;
  description: string;
  category: ResourceCategory;
  fileUrl: string;
  thumbnailUrl: string;
  tags: string[];
  subType?: string;
  driveFileId?: string;
  previewUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
}

interface ManifestPreviewState {
  fileName: string;
  newEntries: ManifestImportEntry[];
  existingCount: number;
  invalidCount: number;
}

/** Convert Google Drive sharing links to direct preview URL */
function toDrivePreviewUrl(item: Pick<ResourceItem, 'previewUrl' | 'driveFileId' | 'fileUrl'>): string | null {
  if (item.previewUrl && isSafeHttpsUrl(item.previewUrl)) return item.previewUrl;
  const id = item.driveFileId || getGoogleDriveId(item.fileUrl);
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}

/** Convert Google Drive sharing links to direct image view URL */
function toDirectImageUrl(raw: string): string {
  const id = getGoogleDriveId(raw);
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w800` : raw.trim();
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.round((b64.length * 3) / 4);
}

/** Compress an uploaded image client-side via <canvas> to max 800px WebP (fallback JPEG) */
async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > MAX_THUMB_WIDTH ? MAX_THUMB_WIDTH / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non disponible.');
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.78);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }

    // If still above ~180 KB, run one tighter pass
    if (estimateDataUrlBytes(dataUrl) > 180 * 1024) {
      const mime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      dataUrl = canvas.toDataURL(mime, 0.62);
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getCategoryIcon(cat: ResourceCategory) {
  switch (cat) {
    case 'Cours PDF':
      return FileText;
    case 'Projet électronique':
      return Cpu;
    case 'Vidéo / Tuto':
      return Play;
    case 'Image / Schéma':
      return ImageIcon;
  }
}

interface ResourceThumbnailProps {
  src: string | null;
  alt: string;
  category: ResourceCategory;
}

/** Safe 16:9 thumbnail with automatic monochrome fallback on load error */
const ResourceThumbnail: React.FC<ResourceThumbnailProps> = ({ src, alt, category }) => {
  const [failed, setFailed] = useState(false);
  const Icon = getCategoryIcon(category);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showImage = Boolean(src && !failed);

  const isSchema = category === 'Image / Schéma';

  return (
    <div
      className={`relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-line ${
        isSchema ? 'bg-[#F5F2EB] p-2 dark:bg-[#0D0D0F]' : 'bg-[#EFEAE0] dark:bg-[#141414]'
      }`}
    >
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`h-full w-full transition-transform duration-500 ease-koda-out group-hover:scale-[1.03] ${
            isSchema ? 'object-contain rounded-lg' : 'object-cover'
          }`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-fg-subtle">
          <Icon className="h-7 w-7 opacity-70" />
          <span className="font-mono text-[10px] uppercase tracking-widest opacity-70">
            {category}
          </span>
        </div>
      )}
      <span className="hub-chip absolute left-2.5 top-2.5 z-10 bg-ink/85 backdrop-blur-sm">
        {category}
      </span>
    </div>
  );
};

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

  // Admin JSON manifest import state
  const manifestInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<ManifestPreviewState | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // Admin create / edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Cours PDF');
  const [fileUrl, setFileUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [statusValue, setStatusValue] = useState<ResourceStatus>('published');

  // Dual-mode thumbnail state
  const [thumbMode, setThumbMode] = useState<'upload' | 'url'>('upload');
  const [thumbDataUrl, setThumbDataUrl] = useState('');
  const [thumbUrlInput, setThumbUrlInput] = useState('');
  const [thumbInfo, setThumbInfo] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Real-time Firestore subscription (non-admin strictly filtered to published; client-side sort avoids composite index)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'resources'))
      : query(collection(db, 'resources'), where('status', '==', 'published'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ResourceItem[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ResourceItem, 'id'>),
          }))
          .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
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
  }, [isAdmin]);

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

  const resetThumbState = () => {
    setThumbMode('upload');
    setThumbDataUrl('');
    setThumbUrlInput('');
    setThumbInfo(null);
    setThumbError(null);
    setCompressing(false);
    setDragging(false);
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setCategory('Cours PDF');
    setFileUrl('');
    setTagsText('');
    setStatusValue('published');
    setFormError(null);
    resetThumbState();
    setModalOpen(true);
  };

  const openEdit = (item: ResourceItem) => {
    setEditing(item);
    setTitle(item.title);
    setDescription(item.description);
    setCategory(item.category);
    setFileUrl(item.fileUrl);
    setTagsText((item.tags ?? []).join(', '));
    setStatusValue(item.status === 'draft' ? 'draft' : 'published');
    setFormError(null);
    setThumbError(null);
    setThumbInfo(null);
    const existingThumb = item.thumbnailUrl ?? '';
    if (existingThumb.startsWith('data:image/')) {
      setThumbMode('upload');
      setThumbDataUrl(existingThumb);
      setThumbUrlInput('');
      setThumbInfo(`${Math.round(estimateDataUrlBytes(existingThumb) / 1024)} Ko`);
    } else if (existingThumb) {
      setThumbMode('url');
      setThumbDataUrl('');
      setThumbUrlInput(existingThumb);
    } else {
      resetThumbState();
    }
    setModalOpen(true);
  };

  const handleImageFile = async (file: File | undefined) => {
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
        setThumbDataUrl('');
        setThumbError(
          `Image encore trop lourde après compression (${Math.round(bytes / 1024)} Ko). Choisissez une image plus simple (max ~250 Ko).`
        );
        return;
      }
      setThumbDataUrl(dataUrl);
      setThumbInfo(`Compressée : ${Math.round(bytes / 1024)} Ko`);
    } catch (err) {
      setThumbError(
        err instanceof Error ? err.message : 'Erreur lors de la compression de l’image.'
      );
    } finally {
      setCompressing(false);
    }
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

    const finalThumbnail =
      thumbMode === 'upload'
        ? thumbDataUrl
        : thumbUrlInput.trim()
          ? toDirectImageUrl(thumbUrlInput.trim())
          : '';

    if (finalThumbnail && !isSafeThumbnailValue(finalThumbnail)) {
      setFormError(
        thumbMode === 'upload'
          ? 'Miniature invalide ou trop lourde.'
          : 'Le lien de miniature doit commencer par https://'
      );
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
        thumbnailUrl: finalThumbnail,
        tags,
        status: statusValue,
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

  const handleToggleStatus = async (item: ResourceItem) => {
    if (!db || !isAdmin) return;
    const nextStatus: ResourceStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      await updateDoc(doc(db, 'resources', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch {
      setError('Impossible de modifier le statut de la ressource.');
    }
  };

  const handleManifestFile = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setImportMessage(null);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: Record<string, unknown>[] } | Record<string, unknown>[];
      const rawItems = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : null;
      if (!rawItems) {
        setError('Format JSON invalide : tableau attendu (ou propriété "items").');
        return;
      }

      const existingIds = new Set(items.map((it) => it.id));
      const newEntries: ManifestImportEntry[] = [];
      let existingCount = 0;
      let invalidCount = 0;

      for (const raw of rawItems) {
        const rawTitle = typeof raw.title === 'string' ? raw.title.trim() : '';
        const rawDesc = typeof raw.description === 'string' ? raw.description.trim() : '';
        const rawCat = typeof raw.category === 'string' ? raw.category.trim() : '';
        const rawFileUrl = typeof raw.fileUrl === 'string' ? raw.fileUrl.trim() : typeof raw.url === 'string' ? raw.url.trim() : '';
        const rawDriveId = typeof raw.driveFileId === 'string' ? raw.driveFileId.trim() : '';
        const rawPreviewUrl = typeof raw.previewUrl === 'string' ? raw.previewUrl.trim() : '';
        const rawSubType = typeof raw.subType === 'string' ? raw.subType.trim() : '';
        const rawMime = typeof raw.mimeType === 'string' ? raw.mimeType.trim() : '';
        const rawSize = typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes) ? raw.sizeBytes : undefined;
        const rawTags = Array.isArray(raw.tags)
          ? raw.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim()).slice(0, 10)
          : [];

        if (
          !rawTitle ||
          !rawDesc ||
          !CATEGORIES.includes(rawCat as ResourceCategory) ||
          !isSafeHttpsUrl(rawFileUrl)
        ) {
          invalidCount += 1;
          continue;
        }

        const driveId = rawDriveId || getGoogleDriveId(rawFileUrl) || undefined;
        const docId = getManifestDocId({ driveFileId: driveId, fileUrl: rawFileUrl, title: rawTitle });

        if (existingIds.has(docId)) {
          existingCount += 1;
          continue;
        }
        existingIds.add(docId);

        let thumb = typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl.trim() : '';
        if (!thumb && rawCat === 'Image / Schéma' && driveId) {
          thumb = `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`;
        }
        if (thumb && !isSafeThumbnailValue(thumb)) {
          thumb = '';
        }

        newEntries.push({
          docId,
          title: rawTitle.slice(0, 160),
          description: rawDesc.slice(0, 2000),
          category: rawCat as ResourceCategory,
          fileUrl: rawFileUrl,
          thumbnailUrl: thumb,
          tags: rawTags,
          ...(rawSubType ? { subType: rawSubType.slice(0, 64) } : {}),
          ...(driveId ? { driveFileId: driveId.slice(0, 128) } : {}),
          ...(rawPreviewUrl && isSafeHttpsUrl(rawPreviewUrl) ? { previewUrl: rawPreviewUrl } : {}),
          ...(rawMime ? { mimeType: rawMime.slice(0, 128) } : {}),
          ...(rawSize !== undefined && rawSize >= 0 ? { sizeBytes: Math.round(rawSize) } : {}),
        });
      }

      setImportPreview({
        fileName: file.name,
        newEntries,
        existingCount,
        invalidCount,
      });
    } catch {
      setError('Impossible de lire ce fichier JSON.');
    }
  };

  const confirmManifestImport = async () => {
    if (!db || !isAdmin || !importPreview || importPreview.newEntries.length === 0) return;
    setImporting(true);
    setError(null);
    let created = 0;
    try {
      for (const entry of importPreview.newEntries) {
        const { docId, ...fields } = entry;
        await setDoc(doc(db, 'resources', docId), {
          ...fields,
          status: 'draft',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created += 1;
      }
      setImportMessage(
        `${created} ressource(s) importée(s) en brouillon (${importPreview.existingCount} déjà présente(s) ignorée(s)).`
      );
      setImportPreview(null);
    } catch {
      setError('Erreur pendant l’import JSON. Vérifiez les droits administrateur.');
    } finally {
      setImporting(false);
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
              className="hub-btn-secondary"
            >
              <FileJson className="h-4 w-4" />
              Importer JSON
            </button>
            <button type="button" onClick={openNew} className="hub-btn-blue">
              <Plus className="h-4 w-4" />
              Ajouter une ressource
            </button>
          </div>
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
                className={`rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-brand-blue bg-brand-blue text-white'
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
            const ytId = item.category === 'Vidéo / Tuto' ? getYouTubeId(item.fileUrl) : null;
            const resolvedThumb =
              item.thumbnailUrl && isSafeThumbnailValue(item.thumbnailUrl)
                ? item.thumbnailUrl.startsWith('data:image/')
                  ? item.thumbnailUrl
                  : toDirectImageUrl(item.thumbnailUrl)
                : ytId
                  ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
                  : null;
            const downloadUrl = toDirectDownloadUrl(item.fileUrl);
            const previewUrl = ytId ? null : toDrivePreviewUrl(item);
            const isDraft = item.status === 'draft';
            const isUnsetStatus = !item.status;

            return (
              <SpotlightCard
                key={item.id}
                as="article"
                className="group flex flex-col justify-between overflow-hidden p-4"
              >
                <div>
                  <ResourceThumbnail
                    src={resolvedThumb}
                    alt={item.title}
                    category={item.category}
                  />

                  {isAdmin && (isDraft || isUnsetStatus) && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className="hub-chip text-[10px]">
                        {isDraft ? 'Brouillon' : 'Sans statut'}
                      </span>
                    </div>
                  )}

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
                <div className="mt-5 space-y-2 border-t border-line pt-4">
                  {ytId ? (
                    <button
                      type="button"
                      onClick={() => setPlayingVideo({ title: item.title, ytId })}
                      className="hub-btn-blue w-full py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Regarder
                    </button>
                  ) : previewUrl ? (
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hub-btn-secondary w-full justify-center py-2 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        Aperçu
                      </a>
                      <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hub-btn-blue w-full justify-center py-2 text-xs"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5 shrink-0" />
                        Télécharger
                      </a>
                    </div>
                  ) : (
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hub-btn-blue w-full py-2 text-xs"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Télécharger / Ouvrir
                    </a>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleToggleStatus(item)}
                      className="w-full rounded-full border border-line bg-surface-deep px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
                    >
                      {item.status === 'published' ? 'Passer en brouillon' : 'Publier'}
                    </button>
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

      {/* Admin Create / Edit Resource Modal (NotebookLM-inspired clean monochrome card) */}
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
            aria-label={editing ? 'Modifier la ressource' : 'Ajouter une ressource'}
            className="relative max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-[24px] border border-black/10 bg-[#FBF9F5] p-6 shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-8"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong dark:hover:bg-white/[0.08]"
              aria-label="Fermer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-6 space-y-1 text-center">
              <h3 className="font-display text-xl font-medium tracking-tight text-fg-strong sm:text-2xl">
                {editing ? 'Modifier la ressource' : 'Ajouter une ressource'}
              </h3>
              <p className="text-xs text-fg-muted">
                Visible publiquement dans la bibliothèque.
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
              placeholder="Ex : Cours GRAFCET & API (PDF)"
              className="hub-input"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <label className="hub-label">Tags (virgules)</label>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Solaire, Arduino, API"
                className="hub-input text-xs"
              />
            </div>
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

          <div>
            <label className="hub-label">Visibilité</label>
            <select
              value={statusValue}
              onChange={(e) => setStatusValue(e.target.value as ResourceStatus)}
              className="hub-select"
            >
              <option value="published">Publiée (visible par tous)</option>
              <option value="draft">Brouillon (admin uniquement)</option>
            </select>
          </div>

          {/* Dual-mode Thumbnail Selector (Upload compressed WebP OR Link URL) */}
          <div className="space-y-3 rounded-2xl border border-line bg-black/[0.02] p-4 dark:bg-white/[0.02]">
            <div className="flex flex-col items-center gap-2.5 text-center">
              <span className="hub-label mb-0">Miniature (optionnelle)</span>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setThumbMode('upload');
                    setThumbError(null);
                  }}
                  className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                    thumbMode === 'upload'
                      ? 'border-fg-strong bg-fg-strong text-ink'
                      : 'border-black/12 bg-black/[0.04] text-fg-muted hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]'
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
                  className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                    thumbMode === 'url'
                      ? 'border-fg-strong bg-fg-strong text-ink'
                      : 'border-black/12 bg-black/[0.04] text-fg-muted hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]'
                  }`}
                >
                  Lien URL
                </button>
              </div>
            </div>

            {thumbMode === 'upload' ? (
              <div className="space-y-2.5">
                {thumbDataUrl ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-ink">
                    <img
                      src={thumbDataUrl}
                      alt="Aperçu miniature"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setThumbDataUrl('');
                        setThumbInfo(null);
                        setThumbError(null);
                      }}
                      className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-line-strong bg-ink/85 px-2.5 py-1 font-mono text-[10px] text-fg-strong backdrop-blur-sm hover:bg-ink"
                    >
                      <X className="h-3 w-3" />
                      Retirer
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
                {thumbError && <p className="text-xs text-fg">{thumbError}</p>}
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
                <p className="text-[11px] leading-relaxed text-fg-subtle">
                  Pour Google Drive, partagez le fichier en « Tous les utilisateurs disposant du
                  lien » — le lien est converti automatiquement pour l’affichage direct.
                </p>
              </div>
            )}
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
            <button type="submit" disabled={saving || compressing} className="hub-btn-blue">
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Publier'}
            </button>
          </div>
        </form>
          </div>
        </div>
      )}

      {/* Admin JSON Manifest Import Preview Modal */}
      <Modal
        open={Boolean(importPreview)}
        onClose={() => {
          if (!importing) setImportPreview(null);
        }}
        title="Importer un manifeste JSON"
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
            <p className="text-xs leading-relaxed text-fg-muted">
              Les nouvelles entrées seront créées en mode <strong>Brouillon</strong> (invisibles
              aux visiteurs jusqu’à validation manuelle). Les entrées déjà présentes ne sont pas
              écrasées.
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
    </div>
  );
};
