import React, { useMemo, useState } from 'react';
import { FolderPlus, Plus } from 'lucide-react';
import { CgeProject } from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { getDateKeyOffset } from '../utils/date';
import { ProjectEmblem } from './projects/ProjectEmblem';
import { ProjectBentoCard, getBentoColSpanClass } from './projects/ProjectBentoCard';
import { ProjectDetailModal } from './projects/ProjectDetailModal';
import { ProjectSubmitTab } from './projects/ProjectSubmitTab';

type ProjectTab = 'ongoing' | 'completed' | 'submit';

const ADMIN_EMAIL = 'dda060060@gmail.com';

export const CgeModule: React.FC = () => {
  const { data, user, addCgeProject, updateCgeProject, deleteCgeProject } = useHub();
  const isAdmin = user?.email === ADMIN_EMAIL;

  const [activeTab, setActiveTab] = useState<ProjectTab>('ongoing');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  // Admin-only create/edit project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CgeProject | null>(null);
  const [skillsInput, setSkillsInput] = useState('');
  const [projectForm, setProjectForm] = useState<Omit<CgeProject, 'id'>>({
    title: '',
    lead: 'Hub TechGenie',
    deadline: getDateKeyOffset(30),
    progress: 0,
    description: '',
    status: 'actif',
    imageUrl: '',
    domain: '',
    summary: '',
    team: '',
    demoUrl: '',
    skillsNeeded: [],
  });

  const ongoingProjects = useMemo(
    () => data.cgeProjects.filter((p) => p.status !== 'termine'),
    [data.cgeProjects]
  );

  const completedProjects = useMemo(
    () => data.cgeProjects.filter((p) => p.status === 'termine'),
    [data.cgeProjects]
  );

  const displayedProjects = activeTab === 'completed' ? completedProjects : ongoingProjects;

  const openNewProject = () => {
    setEditingProject(null);
    setSkillsInput('');
    setProjectForm({
      title: '',
      lead: 'Hub TechGenie',
      deadline: getDateKeyOffset(30),
      progress: 0,
      description: '',
      status: activeTab === 'completed' ? 'termine' : 'actif',
      imageUrl: '',
      domain: '',
      summary: '',
      team: '',
      demoUrl: '',
      skillsNeeded: [],
    });
    setProjectModalOpen(true);
  };

  const openEditProject = (project: CgeProject) => {
    setEditingProject(project);
    setSkillsInput((project.skillsNeeded ?? []).join(', '));
    setProjectForm({
      title: project.title,
      lead: project.lead,
      deadline: project.deadline,
      progress: project.progress,
      description: project.description,
      status: project.status,
      imageUrl: project.imageUrl ?? '',
      domain: project.domain ?? '',
      summary: project.summary ?? '',
      team: project.team ?? '',
      demoUrl: project.demoUrl ?? '',
      skillsNeeded: project.skillsNeeded ?? [],
    });
    setProjectModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title.trim()) return;

    const skills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Omit<CgeProject, 'id'> = {
      ...projectForm,
      title: projectForm.title.trim(),
      description: projectForm.description.trim(),
      imageUrl: projectForm.imageUrl?.trim() || undefined,
      domain: projectForm.domain?.trim() || undefined,
      summary: projectForm.summary?.trim() || undefined,
      team: projectForm.team?.trim() || undefined,
      demoUrl: projectForm.demoUrl?.trim() || undefined,
      skillsNeeded: skills.length > 0 ? skills : undefined,
    };

    if (editingProject) updateCgeProject(editingProject.id, payload);
    else addCgeProject(payload);

    setProjectModalOpen(false);
  };

  const handleDeleteProject = (project: CgeProject) => {
    if (window.confirm(`Supprimer le projet « ${project.title} » ?`)) {
      deleteCgeProject(project.id);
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
              Découvrez nos projets en cours et réalisés, rejoignez une équipe ou proposez votre
              idée.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && activeTab !== 'submit' && (
            <button type="button" onClick={openNewProject} className="hub-btn-secondary">
              <Plus className="h-4 w-4" />
              Ajouter
            </button>
          )}
          <button
            type="button"
            onClick={() => handleTabChange('submit')}
            className="hub-btn-blue rounded-full px-5"
          >
            <Plus className="h-4 w-4" />
            Soumettre un projet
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

      {/* Tab panels */}
      {activeTab === 'submit' ? (
        <ProjectSubmitTab />
      ) : displayedProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-surface px-6 py-16 text-center sm:rounded-3xl">
          <FolderPlus className="h-9 w-9 text-fg-subtle" />
          <p className="mt-3 font-display text-base font-bold text-fg-strong">
            {activeTab === 'completed'
              ? 'Aucun projet réalisé pour le moment.'
              : 'Aucun projet en cours pour le moment.'}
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
            />
          ))}
        </div>
      )}

      {/* Lightbox detail modal (portal, keyboard nav, WhatsApp CTA) */}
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
        >
          <form onSubmit={handleSaveProject} className="space-y-4">
            <div>
              <label className="hub-label">Nom du projet *</label>
              <input
                required
                value={projectForm.title}
                onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                placeholder="Ex : Banc didactique solaire"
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
              <label className="hub-label">Compétences recherchées (séparées par des virgules)</label>
              <input
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="Ex : Arduino, KiCad, Solaire PV"
                className="hub-input"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="hub-label">Image URL (optionnel, https://)</label>
                <input
                  value={projectForm.imageUrl ?? ''}
                  onChange={(e) => setProjectForm({ ...projectForm, imageUrl: e.target.value })}
                  placeholder="https://…"
                  className="hub-input"
                />
              </div>
              <div>
                <label className="hub-label">Lien démo / doc (optionnel, https://)</label>
                <input
                  value={projectForm.demoUrl ?? ''}
                  onChange={(e) => setProjectForm({ ...projectForm, demoUrl: e.target.value })}
                  placeholder="https://…"
                  className="hub-input"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="hub-btn-secondary"
              >
                Annuler
              </button>
              <button type="submit" className="hub-btn-blue">
                {editingProject ? 'Enregistrer' : 'Créer'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
