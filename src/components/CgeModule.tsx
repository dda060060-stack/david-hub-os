import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderPlus,
  ImagePlus,
  Plus,
  Trash2,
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
    updateProject,
    setProjectVisibility,
    deleteProject,
  } = useProjects();
  const isAdmin = user?.email === ADMIN_EMAIL;

  const [activeTab, setActiveTab] = useState<ProjectTab>('ongoing');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
      setActionError(null);
    } catch {
      setActionError('Impossible de modifier la visibilité de ce projet.');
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
      <header className="flex flex-col gap-4 rounded-2xl border border-line/70 bg-ink/80 p-4 backdrop-blur-sm sm:flex-row sm:items-end sm:justify-between sm:rounded-none sm:border-x-0 sm:border-t-0 sm:border-b sm:border-line sm:bg-transparent sm:p-0 sm:pb-6 sm:backdrop-blur-none">
        <div className="min-w-0 sm:flex sm:items-start sm:gap-4">
          {/* Desktop emblem */}
          <div className="hidden shrink-0 sm:block">
            <ProjectEmblem />
          </div>

          <div className="min-w-0">
            {/* Mobile: emblem + title inline on one compact row */}
            <div className="flex items-center gap-3 sm:block">
              <div className="shrink-0 sm:hidden">
                <ProjectEmblem />
              </div>
              <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-fg-strong sm:text-3xl">
                Projet Génie Électrique
              </h1>
            </div>

            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-fg-muted sm:mt-1.5">
              Projets techniques, réalisations, collaboration, formations et vie du Club Génie
              Électrique.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {['Collaboration', 'Club', 'Formations', 'Conférences', 'Rencontres'].map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-line bg-surface-deep/70 px-2.5 py-0.5 font-mono text-[10px] text-fg-muted sm:bg-transparent"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {isAdmin && activeTab !== 'submit' && (
            <button
              type="button"
              onClick={openNewProject}
              className="hub-btn-secondary w-full justify-center sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Ajouter un projet
            </button>
          )}

          <button
            type="button"
            onClick={() => handleTabChange('submit')}
            className="hub-btn-blue w-full justify-center rounded-full px-5 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Soumettre un projet / une demande</span>
            <span className="sm:hidden">Projet / Demande</span>
          </button>
        </div>
      </header>

      {/* Exactly 3 public tabs: En cours / Réalisés / Soumettre (single row on mobile) */}
      <div
        className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2 sm:overflow-visible sm:pb-0"
        role="tablist"
        aria-label="Sections Projet Génie Électrique"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ongoing'}
          onClick={() => handleTabChange('ongoing')}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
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
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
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
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
            activeTab === 'submit'
              ? 'bg-fg-strong text-ink'
              : 'border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong'
          }`}
        >
          <span>Soumettre</span>
        </button>
      </div>

      {actionError && (
        <div className="rounded-xl border border-line-strong bg-surface-deep px-4 py-3 text-sm text-fg">
          {actionError}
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
    </div>
  );
};
