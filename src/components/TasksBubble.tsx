import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, FolderKanban, X } from 'lucide-react';
import { TabId } from '../types';
import { useHub } from '../context/HubContext';
import { useProjects } from '../hooks/useProjects';

interface TasksBubbleProps {
  onNavigate: (tab: TabId) => void;
}

export const TasksBubble: React.FC<TasksBubbleProps> = ({ onNavigate }) => {
  const { isAuthModalOpen } = useHub();
  const { projects, loading } = useProjects();
  const [open, setOpen] = useState(false);

  const ongoingProjects = useMemo(
    () => projects.filter((p) => p.status !== 'termine'),
    [projects]
  );

  const completedProjects = useMemo(
    () => projects.filter((p) => p.status === 'termine'),
    [projects]
  );

  // Show up to 3 recent projects, prioritizing ongoing over completed
  const featuredProjects = useMemo(
    () => [...ongoingProjects, ...completedProjects].slice(0, 3),
    [ongoingProjects, completedProjects]
  );

  const ongoingCount = ongoingProjects.length;
  const completedCount = completedProjects.length;
  const hasProjects = projects.length > 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (isAuthModalOpen) return null;

  const subtitleText = loading
    ? 'Chargement…'
    : !hasProjects
      ? 'Aucun projet publié pour le moment'
      : `${ongoingCount} en cours · ${completedCount} réalisé${completedCount > 1 ? 's' : ''}`;

  return (
    <div className="hidden md:block">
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
          aria-label="Projet Génie Électrique"
          className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-h-[70vh] w-[calc(100vw-2rem)] max-w-[420px] overflow-hidden rounded-[20px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:left-auto sm:right-5 sm:mx-0"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-fg-strong sm:text-base">
                Projet Génie Électrique
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">{subtitleText}</p>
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

          <div className="modal-scroll max-h-[46vh] space-y-2.5 overflow-y-auto p-4">
            {loading ? (
              <p className="py-6 text-center font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Chargement des projets…
              </p>
            ) : !hasProjects ? (
              <div className="rounded-xl border border-line bg-surface-deep/60 p-4 text-center">
                <p className="text-sm leading-relaxed text-fg-muted">
                  Les projets techniques de la communauté apparaîtront ici dès leur publication.
                </p>
              </div>
            ) : (
              featuredProjects.map((project) => {
                const isCompleted = project.status === 'termine';
                const progress =
                  typeof project.progress === 'number'
                    ? Math.max(0, Math.min(100, project.progress))
                    : undefined;
                const meta = [project.domain, project.team || project.lead]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNavigate('cge');
                    }}
                    className="w-full rounded-xl border border-line bg-surface-deep/70 p-3.5 text-left transition-colors hover:border-line-strong hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={isCompleted ? 'hub-chip' : 'hub-chip-blue'}>
                        {isCompleted ? 'Réalisé' : 'En cours'}
                      </span>
                      {project.domain && (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                          {project.domain}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm font-semibold text-fg-strong">{project.title}</p>
                    {meta && (
                      <p className="mt-0.5 truncate text-[11px] text-fg-muted">{meta}</p>
                    )}
                    {progress !== undefined && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
                          <div
                            className="h-full rounded-full bg-brand-blue"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
                          {progress}%
                        </span>
                      </div>
                    )}
                  </button>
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
              {hasProjects ? 'Ouvrir Projet Génie Électrique' : 'Soumettre un projet'}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Pill Bubble */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Afficher les projets"
        className={`${
          ongoingCount > 0 ? 'tasks-bubble-ripple ' : ''
        }fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full border border-black/10 bg-[#141416] px-4 py-2.5 text-xs font-semibold text-white shadow-xl transition-transform duration-200 hover:-translate-y-0.5 dark:border-white/15 dark:bg-[#161618]`}
      >
        <FolderKanban className="h-4 w-4 shrink-0 text-white" />
        <span>Projets</span>
        {ongoingCount > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-blue px-1.5 font-mono text-[10px] font-bold text-white tabular-nums">
            {ongoingCount}
          </span>
        )}
      </button>
    </div>
  );
};
