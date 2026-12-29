import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckSquare, X } from 'lucide-react';
import { TabId } from '../types';
import { useHub } from '../context/HubContext';
import { formatFrenchDate } from '../utils/date';

interface TasksBubbleProps {
  onNavigate: (tab: TabId) => void;
}

export const TasksBubble: React.FC<TasksBubbleProps> = ({ onNavigate }) => {
  const { data, isAuthModalOpen } = useHub();
  const [open, setOpen] = useState(false);

  const activeTasks = useMemo(() => {
    const rank = { haute: 0, moyenne: 1, basse: 2 };
    return data.cgeTasks
      .filter((t) => t.status !== 'terminee')
      .sort((a, b) => rank[a.priority] - rank[b.priority]);
  }, [data.cgeTasks]);

  const highCount = useMemo(
    () => activeTasks.filter((t) => t.priority === 'haute').length,
    [activeTasks]
  );

  const activeProjectsCount = data.cgeProjects.filter((p) => p.status === 'actif').length;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (isAuthModalOpen) return null;

  return (
    <>
      {/* Backdrop when popup is open */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] animate-fade-in sm:bg-transparent sm:backdrop-blur-none"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Popup Panel */}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Tâches prioritaires — Projet Génie Électrique"
          className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-h-[70vh] w-[calc(100vw-2rem)] max-w-[440px] overflow-hidden rounded-[20px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:left-auto sm:right-5 sm:mx-0"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-fg-strong sm:text-base">
                Tâches prioritaires — Projet Génie Électrique
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">
                {activeProjectsCount} projet{activeProjectsCount > 1 ? 's' : ''} actif
                {activeProjectsCount > 1 ? 's' : ''} · {activeTasks.length} tâche
                {activeTasks.length > 1 ? 's' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer"
              className="shrink-0 rounded-full p-1.5 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong dark:hover:bg-white/[0.08]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[46vh] space-y-2 overflow-y-auto p-4">
            {activeTasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-muted">
                Toutes les tâches sont terminées.
              </p>
            ) : (
              activeTasks.slice(0, 6).map((task) => {
                const project = data.cgeProjects.find((p) => p.id === task.projectId);
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-line bg-surface-deep/70 p-3.5 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={task.priority === 'haute' ? 'hub-chip-blue' : 'hub-chip'}
                      >
                        {task.priority}
                      </span>
                      <span className="hub-chip">
                        {task.status === 'en_cours' ? 'En cours' : 'À faire'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-fg-strong">{task.title}</p>
                    <p className="mt-1 truncate text-[11px] text-fg-muted">
                      {project ? project.title : 'Projet Général'} · {task.assignee} ·{' '}
                      {formatFrenchDate(task.deadline)}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-line p-3.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('cge');
              }}
              className="hub-btn-blue w-full py-2.5 text-xs"
            >
              Ouvrir Projet Génie Électrique
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Animated Floating Pill Bubble */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Afficher les tâches prioritaires"
        className="tasks-bubble-ripple fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full border border-black/10 bg-[#141416] px-4 py-2.5 text-xs font-semibold text-white shadow-xl transition-transform duration-200 hover:-translate-y-0.5 dark:border-white/15 dark:bg-[#161618]"
      >
        <CheckSquare className="h-4 w-4 shrink-0 text-white" />
        <span>Projets · {activeTasks.length}</span>
        {highCount > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-blue px-1.5 font-mono text-[10px] font-bold text-white tabular-nums">
            {highCount}
          </span>
        )}
      </button>
    </>
  );
};
