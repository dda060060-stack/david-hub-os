import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Cpu,
  Edit3,
  FileText,
  FolderKanban,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { CgeMeeting, CgeProject, CgeTask, CgeTaskStatus, Priority } from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { formatFrenchDate, getDateKeyOffset, getFutureDateTimeInput } from '../utils/date';

const KANBAN_COLUMNS: { id: CgeTaskStatus; label: string; accent: string }[] = [
  { id: 'a_faire', label: 'À faire', accent: 'text-fg-muted border-line bg-surface-deep' },
  { id: 'en_cours', label: 'En cours', accent: 'text-ink border-fg-strong bg-fg-strong' },
  { id: 'terminee', label: 'Terminées', accent: 'text-fg-strong border-fg/15 bg-fg/[0.06]' },
];

export const CgeModule: React.FC = () => {
  const {
    data,
    addCgeProject,
    updateCgeProject,
    deleteCgeProject,
    addCgeTask,
    updateCgeTask,
    moveCgeTask,
    deleteCgeTask,
    addCgeMeeting,
    updateCgeMeeting,
    deleteCgeMeeting,
  } = useHub();

  const [subTab, setSubTab] = useState<'kanban' | 'projects' | 'meetings'>('kanban');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CgeTask | null>(null);
  const [taskForm, setTaskForm] = useState<Omit<CgeTask, 'id'>>({
    title: '',
    projectId: '',
    status: 'a_faire',
    priority: 'moyenne',
    assignee: 'David',
    deadline: getDateKeyOffset(5),
  });

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CgeProject | null>(null);
  const [projectForm, setProjectForm] = useState<Omit<CgeProject, 'id'>>({
    title: '',
    lead: 'David',
    deadline: getDateKeyOffset(21),
    progress: 0,
    description: '',
    status: 'actif',
  });

  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<CgeMeeting | null>(null);
  const [meetingForm, setMeetingForm] = useState<Omit<CgeMeeting, 'id'>>({
    title: '',
    date: getFutureDateTimeInput(3, 17, 30),
    location: 'Salle projet',
    agenda: '',
    summary: '',
  });

  const openNewTask = (status: CgeTaskStatus = 'a_faire') => {
    setEditingTask(null);
    setTaskForm({
      title: '',
      projectId: data.cgeProjects[0]?.id ?? '',
      status,
      priority: 'moyenne',
      assignee: 'David',
      deadline: getDateKeyOffset(5),
    });
    setTaskModalOpen(true);
  };

  const openEditTask = (t: CgeTask) => {
    setEditingTask(t);
    setTaskForm({
      title: t.title,
      projectId: t.projectId ?? '',
      status: t.status,
      priority: t.priority,
      assignee: t.assignee,
      deadline: t.deadline,
    });
    setTaskModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    const payload = { ...taskForm, projectId: taskForm.projectId || undefined };
    if (editingTask) updateCgeTask(editingTask.id, payload);
    else addCgeTask(payload);
    setTaskModalOpen(false);
  };

  const openNewProject = () => {
    setEditingProject(null);
    setProjectForm({
      title: '',
      lead: 'David',
      deadline: getDateKeyOffset(21),
      progress: 0,
      description: '',
      status: 'actif',
    });
    setProjectModalOpen(true);
  };

  const openEditProject = (p: CgeProject) => {
    setEditingProject(p);
    setProjectForm({
      title: p.title,
      lead: p.lead,
      deadline: p.deadline,
      progress: p.progress,
      description: p.description,
      status: p.status,
    });
    setProjectModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title.trim()) return;
    if (editingProject) updateCgeProject(editingProject.id, projectForm);
    else addCgeProject(projectForm);
    setProjectModalOpen(false);
  };

  const openNewMeeting = () => {
    setEditingMeeting(null);
    setMeetingForm({
      title: '',
      date: getFutureDateTimeInput(3, 17, 30),
      location: 'Salle projet',
      agenda: '',
      summary: '',
    });
    setMeetingModalOpen(true);
  };

  const openEditMeeting = (m: CgeMeeting) => {
    setEditingMeeting(m);
    setMeetingForm({
      title: m.title,
      date: m.date,
      location: m.location,
      agenda: m.agenda,
      summary: m.summary,
    });
    setMeetingModalOpen(true);
  };

  const handleSaveMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingForm.title.trim()) return;
    if (editingMeeting) updateCgeMeeting(editingMeeting.id, meetingForm);
    else addCgeMeeting(meetingForm);
    setMeetingModalOpen(false);
  };

  const primaryActionLabel =
    subTab === 'kanban'
      ? 'Nouvelle tâche'
      : subTab === 'projects'
        ? 'Nouveau projet'
        : 'Nouvelle réunion';

  const handlePrimaryAction = () => {
    if (subTab === 'kanban') openNewTask('a_faire');
    else if (subTab === 'projects') openNewProject();
    else openNewMeeting();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display flex items-center gap-2.5 text-2xl font-extrabold text-fg-strong">
            <Cpu className="h-6 w-6 shrink-0 text-fg-strong" />
            <span className="truncate">Projet Génie Électrique</span>
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Pilotage séparé des projets techniques, tâches Kanban, réunions et comptes-rendus.
          </p>
        </div>
        <button type="button" onClick={handlePrimaryAction} className="hub-btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          {primaryActionLabel}
        </button>
      </header>

      {/* Sub-tabs */}
      <div className="inline-flex flex-wrap rounded-full border border-line bg-surface p-1">
        <button
          type="button"
          onClick={() => setSubTab('kanban')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            subTab === 'kanban'
              ? 'bg-fg/[0.1] text-fg-strong'
              : 'text-fg-muted hover:text-fg-strong'
          }`}
        >
          <FolderKanban className="h-4 w-4" />
          Kanban ({data.cgeTasks.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('projects')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            subTab === 'projects'
              ? 'bg-fg/[0.1] text-fg-strong'
              : 'text-fg-muted hover:text-fg-strong'
          }`}
        >
          <Cpu className="h-4 w-4" />
          Projets ({data.cgeProjects.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('meetings')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            subTab === 'meetings'
              ? 'bg-fg/[0.1] text-fg-strong'
              : 'text-fg-muted hover:text-fg-strong'
          }`}
        >
          <FileText className="h-4 w-4" />
          Réunions &amp; CR ({data.cgeMeetings.length})
        </button>
      </div>

      {/* KANBAN */}
      {subTab === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {KANBAN_COLUMNS.map((col, colIdx) => {
            const tasks = data.cgeTasks.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="hub-card flex flex-col p-4">
                <div className="mb-3 flex items-center justify-between border-b border-line pb-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${col.accent}`}
                    >
                      {col.label}
                    </span>
                    <span className="font-mono text-xs text-fg-subtle tabular-nums">
                      {tasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewTask(col.id)}
                    className="rounded-full p-1 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                    title="Ajouter une tâche ici"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {tasks.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line py-8 text-xs text-fg-subtle">
                    Aucune tâche
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tasks.map((t) => {
                      const project = data.cgeProjects.find((p) => p.id === t.projectId);
                      return (
                        <div
                          key={t.id}
                          className="hub-subcard p-3.5 transition-colors hover:border-line-strong"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={
                                t.priority === 'haute' ? 'hub-chip-solid' : 'hub-chip'
                              }
                            >
                              {t.priority}
                            </span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEditTask(t)}
                                className="rounded-full p-1 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                                title="Modifier"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCgeTask(t.id)}
                                className="rounded-full p-1 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                                title="Supprimer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <h4 className="mt-2 text-sm font-medium text-fg-strong">{t.title}</h4>
                          <p className="mt-1 font-mono text-[11px] text-fg-subtle">
                            {project ? project.title : 'Projet Général'}
                          </p>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px] text-fg-muted">
                            <span className="truncate">
                              {t.assignee} · {formatFrenchDate(t.deadline)}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {colIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => moveCgeTask(t.id, KANBAN_COLUMNS[colIdx - 1].id)}
                                  className="rounded-full border border-line bg-surface p-1 text-fg-muted hover:border-fg-strong hover:text-fg-strong"
                                  title={`Déplacer vers ${KANBAN_COLUMNS[colIdx - 1].label}`}
                                >
                                  <ArrowLeft className="h-3 w-3" />
                                </button>
                              )}
                              {colIdx < KANBAN_COLUMNS.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => moveCgeTask(t.id, KANBAN_COLUMNS[colIdx + 1].id)}
                                  className="rounded-full border border-line bg-surface p-1 text-fg-muted hover:border-fg-strong hover:text-fg-strong"
                                  title={`Déplacer vers ${KANBAN_COLUMNS[colIdx + 1].label}`}
                                >
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* PROJECTS */}
      {subTab === 'projects' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.cgeProjects.map((p) => {
            const linkedTasks = data.cgeTasks.filter((t) => t.projectId === p.id);
            const doneTasks = linkedTasks.filter((t) => t.status === 'terminee').length;
            return (
              <div key={p.id} className="hub-card-hover flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={
                        p.status === 'actif' ? 'hub-chip-solid' : 'hub-chip'
                      }
                    >
                      {p.status}
                    </span>
                    <div className="flex gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditProject(p)}
                        className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCgeProject(p.id)}
                        className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="mt-3 text-lg font-semibold text-fg-strong">{p.title}</h3>
                  <p className="mt-1 text-xs text-fg-muted">
                    Responsable : {p.lead} · Échéance : {formatFrenchDate(p.deadline)}
                  </p>
                  {p.description && (
                    <p className="mt-3 text-sm leading-relaxed text-fg-muted">{p.description}</p>
                  )}
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-fg-muted">
                      Avancement ({doneTasks}/{linkedTasks.length} tâches)
                    </span>
                    <span className="font-mono font-bold text-fg-strong tabular-nums">
                      {p.progress}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={p.progress}
                    onChange={(e) => updateCgeProject(p.id, { progress: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-fg/[0.12] accent-brand-blue"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MEETINGS & SUMMARIES */}
      {subTab === 'meetings' && (
        <div className="space-y-4">
          {[...data.cgeMeetings]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .map((m) => (
              <div key={m.id} className="hub-card p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                      <span className="inline-flex items-center gap-1 font-mono text-fg-muted">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatFrenchDate(m.date, true)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-fg-subtle" />
                        {m.location}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-semibold text-fg-strong">{m.title}</h3>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEditMeeting(m)}
                      className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Modifier"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCgeMeeting(m.id)}
                      className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Supprimer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="hub-subcard p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                      Ordre du jour
                    </p>
                    <p className="mt-1.5 whitespace-pre-line text-sm text-fg">
                      {m.agenda || 'Non précisé.'}
                    </p>
                  </div>
                  <div className="hub-subcard p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-strong">
                      Compte-rendu rapide
                    </p>
                    <p className="mt-1.5 whitespace-pre-line text-sm text-fg">
                      {m.summary || 'À compléter après la réunion.'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={editingTask ? 'Modifier la tâche' : 'Nouvelle tâche'}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label className="hub-label">Titre de la tâche *</label>
            <input
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Ex : Valider le schéma unifilaire"
              className="hub-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Projet associé</label>
              <select
                value={taskForm.projectId}
                onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}
                className="hub-select"
              >
                <option value="">Général (Projet Génie Électrique)</option>
                {data.cgeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="hub-label">Responsable</label>
              <input
                value={taskForm.assignee}
                onChange={(e) => setTaskForm({ ...taskForm, assignee: e.target.value })}
                className="hub-input"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="hub-label">Colonne</label>
              <select
                value={taskForm.status}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, status: e.target.value as CgeTaskStatus })
                }
                className="hub-select"
              >
                <option value="a_faire">À faire</option>
                <option value="en_cours">En cours</option>
                <option value="terminee">Terminée</option>
              </select>
            </div>
            <div>
              <label className="hub-label">Priorité</label>
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as Priority })}
                className="hub-select"
              >
                <option value="haute">Haute</option>
                <option value="moyenne">Moyenne</option>
                <option value="basse">Basse</option>
              </select>
            </div>
            <div>
              <label className="hub-label">Deadline</label>
              <input
                type="date"
                required
                value={taskForm.deadline}
                onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })}
                className="hub-input font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTaskModalOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              {editingTask ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Project Modal */}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="hub-label">Responsable</label>
              <input
                value={projectForm.lead}
                onChange={(e) => setProjectForm({ ...projectForm, lead: e.target.value })}
                className="hub-input"
              />
            </div>
            <div>
              <label className="hub-label">Échéance</label>
              <input
                type="date"
                required
                value={projectForm.deadline}
                onChange={(e) => setProjectForm({ ...projectForm, deadline: e.target.value })}
                className="hub-input font-mono text-xs"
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
                <option value="actif">Actif</option>
                <option value="pause">En pause</option>
                <option value="termine">Terminé</option>
              </select>
            </div>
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
              className="h-2 w-full cursor-pointer accent-brand-blue"
            />
          </div>
          <div>
            <label className="hub-label">Description</label>
            <textarea
              rows={3}
              value={projectForm.description}
              onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
              className="hub-input resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="hub-btn-secondary"
            >
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              {editingProject ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Meeting Modal */}
      <Modal
        open={meetingModalOpen}
        onClose={() => setMeetingModalOpen(false)}
        title={editingMeeting ? 'Modifier la réunion' : 'Nouvelle réunion / Compte-rendu'}
      >
        <form onSubmit={handleSaveMeeting} className="space-y-4">
          <div>
            <label className="hub-label">Objet de la réunion *</label>
            <input
              required
              value={meetingForm.title}
              onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
              placeholder="Ex : Point hebdomadaire d'équipe"
              className="hub-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Date &amp; heure *</label>
              <input
                type="datetime-local"
                required
                value={meetingForm.date}
                onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                className="hub-input font-mono text-xs"
              />
            </div>
            <div>
              <label className="hub-label">Lieu</label>
              <input
                value={meetingForm.location}
                onChange={(e) => setMeetingForm({ ...meetingForm, location: e.target.value })}
                className="hub-input"
              />
            </div>
          </div>
          <div>
            <label className="hub-label">Ordre du jour</label>
            <textarea
              rows={3}
              value={meetingForm.agenda}
              onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
              placeholder="Points à aborder…"
              className="hub-input resize-none"
            />
          </div>
          <div>
            <label className="hub-label">Compte-rendu / Décisions</label>
            <textarea
              rows={3}
              value={meetingForm.summary}
              onChange={(e) => setMeetingForm({ ...meetingForm, summary: e.target.value })}
              placeholder="Résumé des décisions et prochaines étapes…"
              className="hub-input resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMeetingModalOpen(false)}
              className="hub-btn-secondary"
            >
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
