import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileJson,
  FolderPlus,
  ImagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CgeProject, ProjectResource, ProjectResourceType, VisibilityStatus } from '../types';
import { useHub } from '../context/HubContext';
import { useProjects, ProjectInput } from '../hooks/useProjects';
import { Modal } from './Modal';
import { getDateKeyOffset, uid } from '../utils/date';
import {
  MAX_PROJECT_DATA_URL_LENGTH,
  MAX_PROJECT_IMAGE_WIDTH,
  compressImageToDataUrl,
  estimateDataUrlBytes,
  isGoogleDriveFolderUrl,
  isSafeHttpsUrl,
  toDirectImageUrl,
} from '../utils/imageUpload';
import { ProjectEmblem } from './projects/ProjectEmblem';
import { ProjectBentoCard, getBentoColSpanClass } from './projects/ProjectBentoCard';
import { ProjectDetailModal } from './projects/ProjectDetailModal';
import { ProjectSubmitTab } from './projects/ProjectSubmitTab';

type ProjectTab = 'ongoing' | 'completed' | 'submit';

const ADMIN_EMAIL = 'dda060060@gmail.com';

function slugifyTitle(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

interface ProjectImportEntry {
  docId: string;
  input: ProjectInput;
  skippedLocalImage: boolean;
}

interface ProjectImportPreview {
  fileName: string;
  newEntries: ProjectImportEntry[];
  existingCount: number;
  invalidCount: number;
  skippedLocalImageCount: number;
}

function detectResourceType(url: string): ProjectResourceType {
  const lower = url.trim().toLowerCase();
  if (isGoogleDriveFolderUrl(url)) return 'folder';
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('vimeo.com')) {
    return 'video';
  }
  if (lower.endsWith('.pdf') || lower.includes('.pdf?')) return 'pdf';
  return 'link';
}

export const CgeModule: React.FC = () => {
  const { user } = useHub();
  const {
    projects,
    loading,
    error,
    createProject,
    createProjectWithId,
    updateProject,
    setProjectVisibility,
    deleteProject,
  } = useProjects();
  const isAdmin = user?.email === ADMIN_EMAIL;

  const [activeTab, setActiveTab] = useState<ProjectTab>('ongoing');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  // Admin JSON import state
  const manifestInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<ProjectImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Admin-only create/edit project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CgeProject | null>(null);
  const [skillsInput, setSkillsInput] = useState('');
  const [showImageUrlFallback, setShowImageUrlFallback] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [projectForm, setProjectForm] = useState<ProjectInput>({
    title: '',
    lead: 'Hub TechGenie',
    deadline: getDateKeyOffset(30),
    progress: 0,
    description: '',
    status: 'actif',
    visibility: 'published',
    imageUrl: '',
    domain: '',
    summary: '',
    team: '',
    demoUrl: '',
    skillsNeeded: [],
    resources: [],
  });

  const ongoingProjects = useMemo(
    () => projects.filter((p) => p.status !== 'termine'),
    [projects]
  );

  const completedProjects = useMemo(
    () => projects.filter((p) => p.status === 'termine'),
    [projects]
  );

  const displayedProjects = activeTab === 'completed' ? completedProjects : ongoingProjects;

  const resetModalState = () => {
    setImageError(null);
    setSaveError(null);
    setCompressingImage(false);
    setSaving(false);
  };

  const openNewProject = () => {
    resetModalState();
    setEditingProject(null);
    setSkillsInput('');
    setShowImageUrlFallback(false);
    setImageUrlInput('');
    setProjectForm({
      title: '',
      lead: 'Hub TechGenie',
      deadline: getDateKeyOffset(30),
      progress: 0,
      description: '',
      status: activeTab === 'completed' ? 'termine' : 'actif',
      visibility: 'published',
      imageUrl: '',
      domain: '',
      summary: '',
      team: '',
      demoUrl: '',
      skillsNeeded: [],
      resources: [],
    });
    setProjectModalOpen(true);
  };

  const openEditProject = (project: CgeProject) => {
    resetModalState();
    setEditingProject(project);
    setSkillsInput((project.skillsNeeded ?? []).join(', '));
    const existingImg = project.imageUrl ?? '';
    const isRemote = existingImg.startsWith('https://');
    setShowImageUrlFallback(isRemote);
    setImageUrlInput(isRemote ? existingImg : '');
    setProjectForm({
      title: project.title,
      lead: project.lead,
      deadline: project.deadline,
      progress: project.progress,
      description: project.description,
      status: project.status,
      visibility: project.visibility === 'draft' ? 'draft' : 'published',
      imageUrl: existingImg,
      domain: project.domain ?? '',
      summary: project.summary ?? '',
      team: project.team ?? '',
      demoUrl: project.demoUrl ?? '',
      skillsNeeded: project.skillsNeeded ?? [],
      resources: project.resources ?? [],
    });
    setProjectModalOpen(true);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Format non supporté. Utilisez JPEG, PNG ou WebP.');
      return;
    }

    setImageError(null);
    setCompressingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: MAX_PROJECT_IMAGE_WIDTH,
        targetBytes: 220 * 1024,
        maxDataUrlLength: MAX_PROJECT_DATA_URL_LENGTH,
      });

      if (dataUrl.length > MAX_PROJECT_DATA_URL_LENGTH) {
        setImageError(
          'Image encore trop volumineuse après compression (> 300 000 car.). Essayez un visuel plus simple ou utilisez un lien URL.'
        );
        return;
      }

      setProjectForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      setImageUrlInput('');
    } catch {
      setImageError('Impossible de traiter cette image. Vérifiez le fichier choisi.');
    } finally {
      setCompressingImage(false);
    }
  };

  const handleApplyImageUrl = (raw: string) => {
    setImageUrlInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      if (projectForm.imageUrl?.startsWith('https://')) {
        setProjectForm((prev) => ({ ...prev, imageUrl: '' }));
      }
      setImageError(null);
      return;
    }
    if (!isSafeHttpsUrl(trimmed)) {
      setImageError('Le lien image doit commencer par https://');
      return;
    }
    setImageError(null);
    setProjectForm((prev) => ({ ...prev, imageUrl: toDirectImageUrl(trimmed) }));
  };

  const handleAddResource = () => {
    const current = projectForm.resources ?? [];
    if (current.length >= 15) return;
    setProjectForm((prev) => ({
      ...prev,
      resources: [
        ...(prev.resources ?? []),
        { id: uid('res'), label: '', url: '', type: 'pdf' },
      ],
    }));
  };

  const handleUpdateResource = (
    resId: string,
    patch: Partial<Omit<ProjectResource, 'id'>>
  ) => {
    setProjectForm((prev) => ({
      ...prev,
      resources: (prev.resources ?? []).map((r) => {
        if (r.id !== resId) return r;
        const next = { ...r, ...patch };
        if (patch.url !== undefined) {
          const autoType = detectResourceType(patch.url);
          if (autoType !== 'link' || r.type === 'link') {
            next.type = autoType;
          }
        }
        return next;
      }),
    }));
  };

  const handleRemoveResource = (resId: string) => {
    setProjectForm((prev) => ({
      ...prev,
      resources: (prev.resources ?? []).filter((r) => r.id !== resId),
    }));
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title.trim()) return;

    // Validate all non-empty resource URLs are strictly https://
    const cleanedResources = (projectForm.resources ?? []).filter(
      (r) => r.label.trim() || r.url.trim()
    );
    for (const res of cleanedResources) {
      if (!res.label.trim() || !isSafeHttpsUrl(res.url)) {
        setSaveError('Chaque ressource doit avoir un nom et un lien commençant par https://');
        return;
      }
    }

    const skills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: ProjectInput = {
      ...projectForm,
      title: projectForm.title.trim(),
      description: projectForm.description.trim(),
      imageUrl: projectForm.imageUrl?.trim() ?? '',
      domain: projectForm.domain?.trim(),
      summary: projectForm.summary?.trim(),
      team: projectForm.team?.trim(),
      demoUrl: projectForm.demoUrl?.trim(),
      skillsNeeded: skills,
      resources: cleanedResources,
    };

    setSaving(true);
    setSaveError(null);
    try {
      if (editingProject) await updateProject(editingProject.id, payload);
      else await createProject(payload);
      setProjectModalOpen(false);
    } catch {
      setSaveError(
        'Impossible d’enregistrer le projet pour le moment. Vérifiez que les règles Firestore sont déployées.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (project: CgeProject) => {
    if (!window.confirm(`Supprimer le projet « ${project.title} » ?`)) return;
    try {
      await deleteProject(project.id);
    } catch {
      window.alert('Impossible de supprimer ce projet pour le moment.');
    }
  };

  const handleToggleProjectVisibility = async (project: CgeProject) => {
    if (!isAdmin) return;
    const nextVis: VisibilityStatus = project.visibility === 'published' ? 'draft' : 'published';
    try {
      await setProjectVisibility(project.id, nextVis);
    } catch {
      setImportError('Impossible de modifier la visibilité de ce projet.');
    }
  };

  const handleManifestFile = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setImportMessage(null);
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const rawItems = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object'
          ? [parsed]
          : null;
      if (!rawItems) {
        setImportError('Format JSON invalide : objet projet ou tableau attendu.');
        return;
      }

      const existingIds = new Set(projects.map((p) => p.id));
      const existingTitles = new Set(projects.map((p) => slugifyTitle(p.title)));
      const newEntries: ProjectImportEntry[] = [];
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
        const rawDesc = typeof obj.description === 'string' ? obj.description.trim() : '';
        const rawStatus =
          obj.status === 'actif' || obj.status === 'pause' || obj.status === 'termine'
            ? obj.status
            : 'actif';
        const rawProgress =
          typeof obj.progress === 'number' && Number.isFinite(obj.progress)
            ? Math.max(0, Math.min(100, Math.round(obj.progress)))
            : 0;

        if (!rawTitle || !rawDesc) {
          invalidCount += 1;
          continue;
        }

        const slug = slugifyTitle(rawTitle) || `projet-${Date.now()}`;
        const docId = `import-${slug}`;
        if (existingIds.has(docId) || existingTitles.has(slug)) {
          existingCount += 1;
          continue;
        }
        existingIds.add(docId);
        existingTitles.add(slug);

        let imageUrl = '';
        let skippedLocalImage = false;
        if (typeof obj.imageUrl === 'string' && obj.imageUrl.trim()) {
          const img = obj.imageUrl.trim();
          if (isSafeHttpsUrl(img) || (/^data:image\/(webp|jpeg|png);base64,.+/.test(img) && img.length <= MAX_PROJECT_DATA_URL_LENGTH)) {
            imageUrl = img;
          } else {
            skippedLocalImage = true;
            skippedLocalImageCount += 1;
          }
        }

        const resources: ProjectResource[] = Array.isArray(obj.resources)
          ? obj.resources
              .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
              .filter((r) => typeof r.label === 'string' && r.label.trim() && typeof r.url === 'string' && isSafeHttpsUrl(r.url))
              .slice(0, 15)
              .map((r, i) => ({
                id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : uid(`res-${i}`),
                label: (r.label as string).trim().slice(0, 120),
                url: (r.url as string).trim().slice(0, 1000),
                type:
                  r.type === 'pdf' || r.type === 'folder' || r.type === 'video' || r.type === 'link'
                    ? r.type
                    : detectResourceType(r.url as string),
              }))
          : [];

        const skillsNeeded = Array.isArray(obj.skillsNeeded)
          ? obj.skillsNeeded.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim()).slice(0, 15)
          : [];

        newEntries.push({
          docId,
          skippedLocalImage,
          input: {
            title: rawTitle.slice(0, 160),
            description: rawDesc.slice(0, 4000),
            status: rawStatus,
            progress: rawProgress,
            visibility: 'draft',
            lead: typeof obj.lead === 'string' && obj.lead.trim() ? obj.lead.trim().slice(0, 120) : 'Hub TechGenie',
            deadline: typeof obj.deadline === 'string' ? obj.deadline.trim().slice(0, 32) : '',
            domain: typeof obj.domain === 'string' ? obj.domain.trim().slice(0, 80) : '',
            summary: typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 300) : '',
            team: typeof obj.team === 'string' ? obj.team.trim().slice(0, 160) : '',
            demoUrl: typeof obj.demoUrl === 'string' && isSafeHttpsUrl(obj.demoUrl) ? obj.demoUrl.trim().slice(0, 1000) : '',
            imageUrl,
            skillsNeeded,
            resources,
          },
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
      setImportError('Impossible de lire ce fichier JSON.');
    }
  };

  const confirmManifestImport = async () => {
    if (!isAdmin || !importPreview || importPreview.newEntries.length === 0) return;
    setImporting(true);
    setImportError(null);
    let created = 0;
    try {
      for (const entry of importPreview.newEntries) {
        await createProjectWithId(entry.docId, entry.input);
        created += 1;
      }
      const imgNote =
        importPreview.skippedLocalImageCount > 0
          ? ' Chemin image local ignoré : ajoutez la miniature .webp depuis Modifier.'
          : '';
      setImportMessage(
        `${created} projet(s) importé(s) en brouillon (${importPreview.existingCount} déjà présent(s) ignoré(s)).${imgNote}`
      );
      setImportPreview(null);
    } catch {
      setImportError('Erreur pendant l’import JSON. Vérifiez vos droits administrateur.');
    } finally {
      setImporting(false);
    }
  };

  const handleOpenProject = (project: CgeProject) => {
    const idx = displayedProjects.findIndex((p) => p.id === project.id);
    if (idx >= 0) setSelectedIndex(idx);
  };

  const handleTabChange = (next: ProjectTab) => {
    setSelectedIndex(null);
    setActiveTab(next);
  };

  const currentImageIsDataUrl = Boolean(projectForm.imageUrl?.startsWith('data:image/'));
  const currentImageKb = currentImageIsDataUrl
    ? Math.max(1, Math.round(estimateDataUrlBytes(projectForm.imageUrl!) / 1024))
    : null;

  return (
    <div className="space-y-6 pb-12 animate-appear">
      {/* Header with dedicated vector emblem */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <ProjectEmblem />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg-strong sm:text-3xl">
              Projet Génie Électrique
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-fg-muted">
              Projets techniques, réalisations, collaboration, formations et vie du Club Génie
              Électrique.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {['Collaboration', 'Club', 'Formations', 'Conférences', 'Rencontres'].map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-line px-2.5 py-0.5 font-mono text-[10px] text-fg-muted"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && activeTab !== 'submit' && (
            <>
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
              <button type="button" onClick={openNewProject} className="hub-btn-secondary">
                <Plus className="h-4 w-4" />
                Ajouter un projet
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleTabChange('submit')}
            className="hub-btn-blue rounded-full px-5"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Soumettre un projet / une demande</span>
            <span className="sm:hidden">Projet / Demande</span>
          </button>
        </div>
      </header>

      {/* Exactly 3 public tabs: En cours / Réalisés / Soumettre */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Sections Projet Génie Électrique"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ongoing'}
          onClick={() => handleTabChange('ongoing')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === 'ongoing'
              ? 'bg-fg-strong text-ink'
              : 'border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong'
          }`}
        >
          <span>En cours</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
              activeTab === 'ongoing' ? 'bg-ink/15 text-ink' : 'bg-fg/10 text-fg-subtle'
            }`}
          >
            {ongoingProjects.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'completed'}
          onClick={() => handleTabChange('completed')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === 'completed'
              ? 'bg-fg-strong text-ink'
              : 'border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong'
          }`}
        >
          <span>Réalisés</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
              activeTab === 'completed' ? 'bg-ink/15 text-ink' : 'bg-fg/10 text-fg-subtle'
            }`}
          >
            {completedProjects.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'submit'}
          onClick={() => handleTabChange('submit')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === 'submit'
              ? 'bg-fg-strong text-ink'
              : 'border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong'
          }`}
        >
          <span>Soumettre</span>
        </button>
      </div>

      {importError && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-fg">
          {importError}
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

      {/* Tab panels */}
      {activeTab === 'submit' ? (
        <ProjectSubmitTab />
      ) : loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-line bg-surface/60">
          <span className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
            Chargement des projets…
          </span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <p className="text-sm text-fg-muted">{error}</p>
        </div>
      ) : displayedProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-surface px-6 py-16 text-center sm:rounded-3xl">
          <FolderPlus className="h-9 w-9 text-fg-subtle" />
          <p className="mt-3 font-display text-base font-bold text-fg-strong">
            {activeTab === 'completed'
              ? 'Aucun projet réalisé publié pour le moment'
              : 'Aucun projet en cours publié pour le moment'}
          </p>
          <p className="mt-1 max-w-md text-sm text-fg-muted">
            Vous avez une idée technique ou un prototype à lancer avec la communauté ?
          </p>
          <button
            type="button"
            onClick={() => handleTabChange('submit')}
            className="hub-btn-blue mt-5 rounded-full px-5"
          >
            Soumettre un projet
          </button>
        </div>
      ) : (
        <div className="grid auto-rows-[220px] grid-cols-1 gap-4 sm:auto-rows-[245px] sm:gap-5 md:grid-cols-2 lg:grid-cols-12">
          {displayedProjects.map((project, idx) => (
            <ProjectBentoCard
              key={project.id}
              project={project}
              colSpanClass={getBentoColSpanClass(displayedProjects.length, idx)}
              isAdmin={isAdmin}
              onOpen={handleOpenProject}
              onEdit={isAdmin ? openEditProject : undefined}
              onDelete={isAdmin ? handleDeleteProject : undefined}
              onToggleVisibility={isAdmin ? (p) => void handleToggleProjectVisibility(p) : undefined}
            />
          ))}
        </div>
      )}

      {/* Lightbox detail modal (portal, keyboard nav, Drive previews & WhatsApp CTA) */}
      <ProjectDetailModal
        projects={displayedProjects}
        activeIndex={selectedIndex}
        onSelectIndex={setSelectedIndex}
        onClose={() => setSelectedIndex(null)}
      />

      {/* Admin-only Create / Edit Project Modal */}
      {isAdmin && (
        <Modal
          open={projectModalOpen}
          onClose={() => setProjectModalOpen(false)}
          title={editingProject ? 'Modifier le projet' : 'Nouveau projet'}
          maxWidthClass="max-w-xl"
        >
          <form onSubmit={handleSaveProject} className="space-y-4">
            <div>
              <label className="hub-label">Nom du projet *</label>
              <input
                required
                value={projectForm.title}
                onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                placeholder="Ex : Station météo connectée"
                className="hub-input"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="hub-label">Domaine (optionnel)</label>
                <input
                  value={projectForm.domain ?? ''}
                  onChange={(e) => setProjectForm({ ...projectForm, domain: e.target.value })}
                  placeholder="Ex : Solaire, Automatisme, Robotique"
                  className="hub-input"
                />
              </div>
              <div>
                <label className="hub-label">Statut</label>
                <select
                  value={projectForm.status}
                  onChange={(e) =>
                    setProjectForm({
                      ...projectForm,
                      status: e.target.value as CgeProject['status'],
                    })
                  }
                  className="hub-select"
                >
                  <option value="actif">En cours</option>
                  <option value="pause">En pause</option>
                  <option value="termine">Réalisé</option>
                </select>
              </div>
            </div>

            <div>
              <label className="hub-label">Résumé court (carte Bento, optionnel)</label>
              <input
                value={projectForm.summary ?? ''}
                onChange={(e) => setProjectForm({ ...projectForm, summary: e.target.value })}
                placeholder="Une phrase concise affichée sur la carte"
                className="hub-input"
              />
            </div>

            <div>
              <label className="hub-label">Description complète *</label>
              <textarea
                required
                rows={3}
                value={projectForm.description}
                onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                className="hub-input resize-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="hub-label">Équipe / Responsable</label>
                <input
                  value={projectForm.team ?? projectForm.lead}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, team: e.target.value, lead: e.target.value })
                  }
                  className="hub-input"
                />
              </div>
              <div>
                <label className="hub-label">Avancement : {projectForm.progress}%</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={projectForm.progress}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, progress: Number(e.target.value) })
                  }
                  className="mt-2 h-2 w-full cursor-pointer accent-brand-blue"
                />
              </div>
            </div>

            <div>
              <label className="hub-label">Visibilité</label>
              <select
                value={projectForm.visibility ?? 'published'}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    visibility: e.target.value as VisibilityStatus,
                  })
                }
                className="hub-select"
              >
                <option value="published">Publié (visible par tous)</option>
                <option value="draft">Brouillon (admin uniquement)</option>
              </select>
            </div>

            <div>
              <label className="hub-label">Compétences recherchées (séparées par des virgules)</label>
              <input
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="Ex : Arduino, KiCad, Solaire PV"
                className="hub-input"
              />
            </div>

            {/* Image Upload from Device Memory + Optional URL Fallback */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface-deep/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="hub-label mb-0">Image de couverture (optionnel)</label>
                {currentImageKb !== null && (
                  <span className="font-mono text-[10px] text-fg-subtle">
                    Compressée : {currentImageKb} Ko
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageFile}
                className="hidden"
              />

              {projectForm.imageUrl ? (
                <div className="space-y-2">
                  <div className="relative aspect-[16/9] max-h-44 w-full overflow-hidden rounded-lg border border-line bg-black">
                    <img
                      src={projectForm.imageUrl}
                      alt="Aperçu du projet"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={compressingImage}
                      className="hub-btn-secondary px-3 py-1.5 text-xs"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Changer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProjectForm((prev) => ({ ...prev, imageUrl: '' }));
                        setImageUrlInput('');
                        setImageError(null);
                      }}
                      className="hub-btn-secondary px-3 py-1.5 text-xs"
                    >
                      Retirer
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressingImage}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-blue/50 hover:text-fg-strong"
                >
                  <ImagePlus className="h-4 w-4" />
                  {compressingImage
                    ? 'Compression en cours…'
                    : 'Importer une image depuis l’appareil (JPEG, PNG, WebP)'}
                </button>
              )}

              {imageError && <p className="text-xs text-danger">{imageError}</p>}

              <button
                type="button"
                onClick={() => setShowImageUrlFallback((prev) => !prev)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-subtle transition-colors hover:text-fg-strong"
              >
                {showImageUrlFallback ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                Ou coller un lien image
              </button>

              {showImageUrlFallback && (
                <input
                  value={imageUrlInput}
                  onChange={(e) => handleApplyImageUrl(e.target.value)}
                  placeholder="https://… (lien direct ou Google Drive)"
                  className="hub-input text-xs"
                />
              )}
            </div>

            {/* Dynamic Multiple Resources (PDF, Drive folders, Videos, Links) */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface-deep/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="hub-label mb-0">Ressources &amp; liens (optionnel)</label>
                <button
                  type="button"
                  onClick={handleAddResource}
                  disabled={(projectForm.resources ?? []).length >= 15}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-fg-strong transition-colors hover:border-line-strong disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Ajouter une ressource
                </button>
              </div>

              {(projectForm.resources ?? []).length > 0 && (
                <div className="space-y-2.5">
                  {(projectForm.resources ?? []).map((res) => (
                    <div
                      key={res.id}
                      className="space-y-2 rounded-lg border border-line bg-surface p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <select
                          value={res.type}
                          onChange={(e) =>
                            handleUpdateResource(res.id, {
                              type: e.target.value as ProjectResourceType,
                            })
                          }
                          className="hub-select w-36 py-1.5 text-xs"
                          aria-label="Type de ressource"
                        >
                          <option value="pdf">PDF</option>
                          <option value="folder">Dossier Drive</option>
                          <option value="video">Vidéo</option>
                          <option value="link">Lien</option>
                        </select>
                        <input
                          value={res.label}
                          onChange={(e) =>
                            handleUpdateResource(res.id, { label: e.target.value })
                          }
                          placeholder="Nom affiché (ex : Schéma unifilaire.pdf)"
                          className="hub-input flex-1 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveResource(res.id)}
                          aria-label="Supprimer cette ressource"
                          className="shrink-0 rounded-lg border border-line p-2 text-fg-subtle transition-colors hover:border-danger/50 hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        value={res.url}
                        onChange={(e) =>
                          handleUpdateResource(res.id, { url: e.target.value })
                        }
                        placeholder="https://drive.google.com/… ou https://youtube.com/…"
                        className="hub-input py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-fg-subtle">
                Pour Google Drive, réglez le partage sur : Tous les utilisateurs disposant du lien
                (Lecteur).
              </p>
            </div>

            {saveError && <p className="text-xs text-danger">{saveError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="hub-btn-secondary"
              >
                Annuler
              </button>
              <button type="submit" disabled={saving || compressingImage} className="hub-btn-blue">
                {saving ? 'Enregistrement…' : editingProject ? 'Enregistrer' : 'Créer'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Admin JSON Import Preview Modal */}
      {isAdmin && (
        <Modal
          open={Boolean(importPreview)}
          onClose={() => {
            if (!importing) setImportPreview(null);
          }}
          title="Importer un projet JSON"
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
                Les nouvelles entrées seront enregistrées en mode <strong>Brouillon</strong>{' '}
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
