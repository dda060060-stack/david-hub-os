import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  MapPin,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { Course, DAYS_OF_WEEK, DayOfWeek, Evaluation, EvaluationStatus, Priority } from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { formatFrenchDate, getCountdown, getFutureDateTimeInput, timeToMinutes } from '../utils/date';

const COLOR_OPTIONS = ['#C6D5FC', '#7A81A1', '#23A55A', '#D97706', '#3B5BDB', '#94A3B8'];

export const AcademicModule: React.FC = () => {
  const {
    data,
    addCourse,
    updateCourse,
    deleteCourse,
    addEvaluation,
    updateEvaluation,
    deleteEvaluation,
  } = useHub();

  const [subTab, setSubTab] = useState<'schedule' | 'evaluations'>('schedule');
  const [selectedDayFilter, setSelectedDayFilter] = useState<DayOfWeek | 'all'>('all');
  const [showPastEvals, setShowPastEvals] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Course modal state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseForm, setCourseForm] = useState<Omit<Course, 'id'>>({
    subject: '',
    day: 'Lundi',
    startTime: '08:00',
    endTime: '10:00',
    room: '',
    teacher: '',
    notes: '',
    color: COLOR_OPTIONS[0],
  });

  // Evaluation modal state
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [editingEval, setEditingEval] = useState<Evaluation | null>(null);
  const [evalForm, setEvalForm] = useState<Omit<Evaluation, 'id'>>({
    title: '',
    subject: '',
    dueDate: getFutureDateTimeInput(3, 9, 0),
    coefficient: 2,
    priority: 'moyenne',
    status: 'a_faire',
    notes: '',
  });

  const openNewCourse = (defaultDay: DayOfWeek = 'Lundi') => {
    setEditingCourse(null);
    setCourseForm({
      subject: '',
      day: defaultDay,
      startTime: '08:00',
      endTime: '10:00',
      room: '',
      teacher: '',
      notes: '',
      color: COLOR_OPTIONS[0],
    });
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCourseForm({
      subject: c.subject,
      day: c.day,
      startTime: c.startTime,
      endTime: c.endTime,
      room: c.room,
      teacher: c.teacher,
      notes: c.notes ?? '',
      color: c.color,
    });
    setCourseModalOpen(true);
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseForm.subject.trim()) return;
    if (editingCourse) {
      updateCourse(editingCourse.id, courseForm);
    } else {
      addCourse(courseForm);
    }
    setCourseModalOpen(false);
  };

  const openNewEval = () => {
    setEditingEval(null);
    setEvalForm({
      title: '',
      subject: data.courses[0]?.subject ?? '',
      dueDate: getFutureDateTimeInput(3, 9, 0),
      coefficient: 2,
      priority: 'haute',
      status: 'a_faire',
      notes: '',
    });
    setEvalModalOpen(true);
  };

  const openEditEval = (ev: Evaluation) => {
    setEditingEval(ev);
    setEvalForm({
      title: ev.title,
      subject: ev.subject,
      dueDate: ev.dueDate,
      coefficient: ev.coefficient,
      priority: ev.priority,
      status: ev.status,
      notes: ev.notes ?? '',
    });
    setEvalModalOpen(true);
  };

  const handleSaveEval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalForm.title.trim()) return;
    if (editingEval) {
      updateEvaluation(editingEval.id, evalForm);
    } else {
      addEvaluation(evalForm);
    }
    setEvalModalOpen(false);
  };

  const daysToDisplay = selectedDayFilter === 'all' ? DAYS_OF_WEEK : [selectedDayFilter];

  const sortedEvaluations = useMemo(() => {
    return [...data.evaluations]
      .filter((ev) => {
        if (showPastEvals) return true;
        return ev.status !== 'rendu' || new Date(ev.dueDate).getTime() >= now;
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [data.evaluations, showPastEvals, now]);

  const cycleEvalStatus = (ev: Evaluation) => {
    const order: EvaluationStatus[] = ['a_faire', 'en_cours', 'rendu'];
    const next = order[(order.indexOf(ev.status) + 1) % order.length];
    updateEvaluation(ev.id, { status: next });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display flex items-center gap-2.5 text-2xl font-extrabold text-fg-strong">
            <CalendarClock className="h-6 w-6 shrink-0 text-accent" />
            <span className="truncate">Académique</span>
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Planning hebdomadaire du lundi au samedi et suivi dynamique de vos évaluations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (subTab === 'schedule' ? openNewCourse() : openNewEval())}
          className="hub-btn-primary shrink-0"
        >
          <Plus className="h-4 w-4" />
          {subTab === 'schedule' ? 'Ajouter un cours' : 'Nouvelle évaluation'}
        </button>
      </header>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              subTab === 'schedule'
                ? 'bg-fg/[0.1] text-fg-strong'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Emploi du temps ({data.courses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('evaluations')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              subTab === 'evaluations'
                ? 'bg-fg/[0.1] text-fg-strong'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Évaluations ({data.evaluations.filter((e) => e.status !== 'rendu').length})
          </button>
        </div>

        {subTab === 'schedule' ? (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDayFilter('all')}
              className={`rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-colors ${
                selectedDayFilter === 'all'
                  ? 'border-line-strong bg-fg/[0.1] text-fg-strong'
                  : 'border-line text-fg-muted hover:text-fg-strong'
              }`}
            >
              Tous
            </button>
            {DAYS_OF_WEEK.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDayFilter(day)}
                className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  selectedDayFilter === day
                    ? 'border-accent/40 bg-accent/15 text-accent'
                    : 'border-line text-fg-muted hover:text-fg-strong'
                }`}
              >
                {day.slice(0, 3)}.
              </button>
            ))}
          </div>
        ) : (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              checked={showPastEvals}
              onChange={(e) => setShowPastEvals(e.target.checked)}
              className="rounded border-line-strong bg-ink-raised accent-accent"
            />
            Afficher aussi les évaluations rendues
          </label>
        )}
      </div>

      {/* SCHEDULE VIEW */}
      {subTab === 'schedule' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {daysToDisplay.map((day) => {
            const courses = data.courses
              .filter((c) => c.day === day)
              .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
            return (
              <div key={day} className="hub-card flex flex-col p-4">
                <div className="mb-3 flex items-center justify-between border-b border-line pb-2.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-fg-strong">{day}</h3>
                    <span className="rounded-full border border-line bg-surface-deep px-2 py-0.5 font-mono text-[10px] text-fg-muted tabular-nums">
                      {courses.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewCourse(day)}
                    className="rounded-full p-1 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-accent"
                    title={`Ajouter un cours le ${day}`}
                    aria-label={`Ajouter un cours le ${day}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {courses.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line py-6 text-xs text-fg-subtle">
                    Journée libre
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {courses.map((c) => (
                      <div
                        key={c.id}
                        className="hub-subcard group relative overflow-hidden p-3 transition-colors hover:border-line-strong"
                      >
                        <span className="sr-only" />
                        <div className="pl-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-fg-muted tabular-nums">
                              {c.startTime} — {c.endTime}
                            </span>
                            <div className="flex items-center gap-0.5 opacity-75 transition-opacity group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => openEditCourse(c)}
                                className="rounded-full p-1 text-fg-muted hover:bg-fg/[0.08] hover:text-fg-strong"
                                title="Modifier"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCourse(c.id)}
                                className="rounded-full p-1 text-fg-muted hover:bg-danger/15 hover:text-danger"
                                title="Supprimer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-fg-strong">{c.subject}</h4>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-muted">
                            {c.room && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-accent" />
                                {c.room}
                              </span>
                            )}
                            {c.teacher && (
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3 w-3 text-fg-subtle" />
                                {c.teacher}
                              </span>
                            )}
                          </div>
                          {c.notes && (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-fg-subtle">
                              {c.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* EVALUATIONS VIEW */
        <div className="space-y-3">
          {sortedEvaluations.length === 0 ? (
            <div className="hub-card p-8 text-center text-sm text-fg-muted">
              <GraduationCap className="mx-auto mb-2 h-8 w-8 text-fg-subtle" />
              Aucune évaluation affichée. Ajoutez votre prochain devoir ou examen.
            </div>
          ) : (
            sortedEvaluations.map((ev) => {
              const cd = getCountdown(ev.dueDate, now);
              return (
                <div
                  key={ev.id}
                  className={`hub-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    ev.status === 'rendu' ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => cycleEvalStatus(ev)}
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        ev.status === 'rendu'
                          ? 'border-success/40 bg-success/15 text-success'
                          : ev.status === 'en_cours'
                            ? 'border-accent/40 bg-accent/15 text-accent'
                            : 'border-line-strong bg-surface-deep text-fg-muted hover:border-accent/45'
                      }`}
                      title="Changer le statut (À faire → En cours → Rendu)"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            ev.priority === 'haute' ? 'hub-chip-solid' : 'hub-chip'
                          }
                        >
                          {ev.priority}
                        </span>
                        <span className="hub-chip text-[10px]">Coef. {ev.coefficient}</span>
                        <span className="text-xs text-fg-muted">{ev.subject}</span>
                      </div>
                      <h3
                        className={`mt-1 text-base font-semibold ${
                          ev.status === 'rendu' ? 'text-fg-muted line-through' : 'text-fg-strong'
                        }`}
                      >
                        {ev.title}
                      </h3>
                      <p className="mt-1 text-xs text-fg-muted">
                        Échéance : {formatFrenchDate(ev.dueDate, true)}
                        {ev.notes && ` — ${ev.notes}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div
                      className={`rounded-xl border px-3 py-2 text-right ${
                        ev.status === 'rendu'
                          ? 'border-line bg-surface-deep text-fg-muted'
                          : cd.isPast
                            ? 'border-danger/40 bg-surface-deep text-danger'
                            : cd.isUrgent
                              ? 'border-fg-strong bg-fg-strong text-ink'
                              : 'border-line bg-[#18181B] text-fg-strong'
                      }`}
                    >
                      <p className="flex items-center justify-end gap-1 font-mono text-sm font-bold tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {ev.status === 'rendu' ? 'Rendu' : cd.label}
                      </p>
                      <p className="font-mono text-[10px] opacity-85">
                        {ev.status === 'rendu'
                          ? 'Terminé'
                          : cd.isPast
                            ? 'En retard'
                            : cd.isUrgent
                              ? 'Prioritaire'
                              : 'Restant'}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditEval(ev)}
                        className="rounded-full p-2 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                        title="Modifier"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEvaluation(ev.id)}
                        className="rounded-full p-2 text-fg-muted transition-colors hover:bg-danger/15 hover:text-danger"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Course Modal */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Modifier le cours' : 'Ajouter un cours'}
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div>
            <label className="hub-label">Matière *</label>
            <input
              required
              value={courseForm.subject}
              onChange={(e) => setCourseForm({ ...courseForm, subject: e.target.value })}
              placeholder="Ex : Automatisme & API"
              className="hub-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="hub-label">Jour</label>
              <select
                value={courseForm.day}
                onChange={(e) => setCourseForm({ ...courseForm, day: e.target.value as DayOfWeek })}
                className="hub-select"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="hub-label">Début</label>
              <input
                type="time"
                required
                value={courseForm.startTime}
                onChange={(e) => setCourseForm({ ...courseForm, startTime: e.target.value })}
                className="hub-input font-mono"
              />
            </div>
            <div>
              <label className="hub-label">Fin</label>
              <input
                type="time"
                required
                value={courseForm.endTime}
                onChange={(e) => setCourseForm({ ...courseForm, endTime: e.target.value })}
                className="hub-input font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Salle</label>
              <input
                value={courseForm.room}
                onChange={(e) => setCourseForm({ ...courseForm, room: e.target.value })}
                placeholder="Ex : Salle B204"
                className="hub-input"
              />
            </div>
            <div>
              <label className="hub-label">Enseignant</label>
              <input
                value={courseForm.teacher}
                onChange={(e) => setCourseForm({ ...courseForm, teacher: e.target.value })}
                placeholder="Ex : Dr. Kaboré"
                className="hub-input"
              />
            </div>
          </div>
          <div>
            <label className="hub-label">Notes</label>
            <textarea
              rows={2}
              value={courseForm.notes}
              onChange={(e) => setCourseForm({ ...courseForm, notes: e.target.value })}
              placeholder="Chapitre prévu, matériel à apporter…"
              className="hub-input resize-none"
            />
          </div>
          <div>
            <label className="hub-label">Repère couleur</label>
            <div className="flex gap-2">
              {COLOR_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCourseForm({ ...courseForm, color: hex })}
                  className={`h-7 w-7 rounded-full border-2 transition ${
                    courseForm.color === hex
                      ? 'scale-110 border-fg-strong'
                      : 'border-transparent opacity-70'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCourseModalOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              {editingCourse ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Evaluation Modal */}
      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title={editingEval ? 'Modifier l’évaluation' : 'Nouvelle évaluation / devoir'}
      >
        <form onSubmit={handleSaveEval} className="space-y-4">
          <div>
            <label className="hub-label">Intitulé *</label>
            <input
              required
              value={evalForm.title}
              onChange={(e) => setEvalForm({ ...evalForm, title: e.target.value })}
              placeholder="Ex : DS — GRAFCET & API"
              className="hub-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Matière *</label>
              <input
                required
                value={evalForm.subject}
                onChange={(e) => setEvalForm({ ...evalForm, subject: e.target.value })}
                placeholder="Ex : Automatisme"
                className="hub-input"
              />
            </div>
            <div>
              <label className="hub-label">Date limite *</label>
              <input
                type="datetime-local"
                required
                value={evalForm.dueDate}
                onChange={(e) => setEvalForm({ ...evalForm, dueDate: e.target.value })}
                className="hub-input font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="hub-label">Coefficient</label>
              <input
                type="number"
                min={0.5}
                max={20}
                step={0.5}
                value={evalForm.coefficient}
                onChange={(e) =>
                  setEvalForm({ ...evalForm, coefficient: Number(e.target.value) || 1 })
                }
                className="hub-input font-mono"
              />
            </div>
            <div>
              <label className="hub-label">Priorité</label>
              <select
                value={evalForm.priority}
                onChange={(e) => setEvalForm({ ...evalForm, priority: e.target.value as Priority })}
                className="hub-select"
              >
                <option value="haute">Haute</option>
                <option value="moyenne">Moyenne</option>
                <option value="basse">Basse</option>
              </select>
            </div>
            <div>
              <label className="hub-label">Statut</label>
              <select
                value={evalForm.status}
                onChange={(e) =>
                  setEvalForm({ ...evalForm, status: e.target.value as EvaluationStatus })
                }
                className="hub-select"
              >
                <option value="a_faire">À faire</option>
                <option value="en_cours">En cours</option>
                <option value="rendu">Rendu</option>
              </select>
            </div>
          </div>
          <div>
            <label className="hub-label">Notes / Consignes</label>
            <textarea
              rows={2}
              value={evalForm.notes}
              onChange={(e) => setEvalForm({ ...evalForm, notes: e.target.value })}
              placeholder="Chapitres à réviser, format attendu…"
              className="hub-input resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEvalModalOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              {editingEval ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
