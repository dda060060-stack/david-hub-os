import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  PlayCircle,
  Users,
  X,
} from 'lucide-react';
import { CgeProject, ProjectResource, ProjectResourceType } from '../../types';
import { PROJECT_CONTACT, buildWhatsAppUrl } from '../../config/contact';
import { getGoogleDrivePreviewUrl, isSafeHttpsUrl } from '../../utils/imageUpload';

interface ProjectDetailModalProps {
  projects: CgeProject[];
  activeIndex: number | null;
  onSelectIndex: (nextIndex: number) => void;
  onClose: () => void;
}

function getResourceMeta(type: ProjectResourceType) {
  switch (type) {
    case 'pdf':
      return { Icon: FileText, openLabel: 'Ouvrir', badge: 'PDF' };
    case 'folder':
      return { Icon: FolderOpen, openLabel: 'Ouvrir le dossier', badge: 'Dossier Drive' };
    case 'video':
      return { Icon: PlayCircle, openLabel: 'Ouvrir', badge: 'Vidéo' };
    default:
      return { Icon: ExternalLink, openLabel: 'Ouvrir', badge: 'Lien' };
  }
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  projects,
  activeIndex,
  onSelectIndex,
  onClose,
}) => {
  const [imgError, setImgError] = useState(false);
  const [previewResourceId, setPreviewResourceId] = useState<string | null>(null);
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < projects.length;
  const project = isOpen ? projects[activeIndex] : null;
  const total = projects.length;

  useEffect(() => {
    setImgError(false);
    setPreviewResourceId(null);
  }, [project?.id]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && total > 1) {
        onSelectIndex((activeIndex - 1 + total) % total);
      } else if (e.key === 'ArrowRight' && total > 1) {
        onSelectIndex((activeIndex + 1) % total);
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, activeIndex, total, onSelectIndex, onClose]);

  const effectiveResources = useMemo<ProjectResource[]>(() => {
    if (!project) return [];
    const list = (project.resources ?? []).filter(
      (r) => r.label.trim() && isSafeHttpsUrl(r.url)
    );
    if (list.length > 0) return list;
    // Backward compatibility with legacy single `demoUrl`
    if (project.demoUrl && isSafeHttpsUrl(project.demoUrl)) {
      return [
        {
          id: 'legacy-demo',
          label: 'Démonstration / documentation',
          url: project.demoUrl,
          type: 'link',
        },
      ];
    }
    return [];
  }, [project]);

  if (!isOpen || !project || activeIndex === null || typeof document === 'undefined') {
    return null;
  }

  const hasValidImage = Boolean(project.imageUrl && project.imageUrl.trim() && !imgError);
  const isCompleted = project.status === 'termine';
  const progressValue =
    typeof project.progress === 'number'
      ? Math.max(0, Math.min(100, project.progress))
      : undefined;

  const waMessage = `Bonjour Hub TechGenie, je souhaite participer au projet « ${project.title} ». Voici mon profil / ma disponibilité : `;
  const hasGoogleForm = Boolean(
    PROJECT_CONTACT.googleFormUrl && isSafeHttpsUrl(PROJECT_CONTACT.googleFormUrl)
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fade-in sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={project.title}
        className="relative flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[680px] flex-col overflow-hidden rounded-[22px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:w-full"
      >
        {/* Top counter pill + close button */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between">
          {total > 1 ? (
            <span className="rounded-full border border-white/15 bg-black/65 px-3 py-1 font-mono text-[11px] font-medium text-white backdrop-blur-sm">
              {activeIndex + 1} / {total}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#18181B] shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-white/15 dark:bg-[#161618]/90 dark:text-white dark:hover:bg-[#222226]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Visual header with blurred backdrop copy or refined blueprint fallback */}
        <div className="relative h-[200px] w-full shrink-0 overflow-hidden border-b border-line bg-[#060f1c] sm:h-[260px]">
          {hasValidImage ? (
            <>
              <img
                src={project.imageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
              />
              <img
                src={project.imageUrl}
                alt={project.title}
                onError={() => setImgError(true)}
                className="relative z-10 h-full w-full object-contain p-2"
              />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#060f1c] via-[#040a14] to-[#02060d]">
              <div
                className="absolute inset-0 opacity-30"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                  backgroundSize: '48px 48px',
                }}
              />
              <div className="flex h-full items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  fill="none"
                  className="h-28 w-28 text-white opacity-[0.16]"
                  aria-hidden="true"
                >
                  <polygon
                    points="40,10 80,10 110,40 110,80 80,110 40,110 10,80 10,40"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M66 30 L42 64 H59 L54 90 L78 56 H61 L66 30Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          )}

          {/* Previous / Next navigation arrows */}
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex - 1 + total) % total)}
                aria-label="Projet précédent"
                className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex + 1) % total)}
                aria-label="Projet suivant"
                className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Scrollable details body */}
        <div className="modal-scroll flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={isCompleted ? 'hub-chip' : 'hub-chip-blue'}>
                {isCompleted ? 'Réalisé' : project.status === 'pause' ? 'En pause' : 'En cours'}
              </span>
              {project.domain && <span className="hub-chip">{project.domain}</span>}
            </div>

            <h2 className="break-words font-display text-xl font-extrabold leading-snug tracking-tight text-fg-strong sm:text-2xl">
              {project.title}
            </h2>

            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-fg-muted">
              {project.description}
            </p>

            {/* Progress bar */}
            {progressValue !== undefined && (
              <div className="space-y-1.5 rounded-xl border border-line bg-surface-deep/70 p-3.5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="uppercase tracking-wider text-fg-subtle">Avancement</span>
                  <span className="font-semibold text-fg-strong">{progressValue}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-fg/10">
                  <div
                    className="h-full rounded-full bg-brand-blue transition-all duration-500"
                    style={{ width: `${progressValue}%` }}
                  />
                </div>
              </div>
            )}

            {/* Team / Lead */}
            {(project.team || project.lead) && (
              <div className="flex items-center gap-2 text-xs text-fg-muted sm:text-sm">
                <Users className="h-4 w-4 shrink-0 text-fg-subtle" />
                <span>
                  <strong className="font-medium text-fg-strong">Équipe :</strong>{' '}
                  {project.team || project.lead}
                </span>
              </div>
            )}

            {/* Skills needed */}
            {project.skillsNeeded && project.skillsNeeded.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                  Compétences recherchées
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {project.skillsNeeded.map((skill) => (
                    <span key={skill} className="hub-chip">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Multiple Resources & Drive Previews */}
            {effectiveResources.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                  Ressources &amp; documents
                </p>
                <div className="space-y-2">
                  {effectiveResources.map((res) => {
                    const { Icon, openLabel, badge } = getResourceMeta(res.type);
                    const previewUrl =
                      res.type === 'pdf' || res.type === 'video'
                        ? getGoogleDrivePreviewUrl(res.url)
                        : null;
                    const isPreviewing = previewResourceId === res.id && Boolean(previewUrl);

                    return (
                      <div
                        key={res.id}
                        className="overflow-hidden rounded-xl border border-line bg-surface-deep/60"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-fg-strong">
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-fg-strong sm:text-sm">
                                {res.label}
                              </p>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                                {badge}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {previewUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewResourceId(isPreviewing ? null : res.id)
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
                              >
                                {isPreviewing ? (
                                  <>
                                    <EyeOff className="h-3 w-3" />
                                    Refermer l’aperçu
                                  </>
                                ) : (
                                  <>
                                    <Eye className="h-3 w-3" />
                                    Aperçu
                                  </>
                                )}
                              </button>
                            )}
                            <a
                              href={res.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-brand-blue transition-colors hover:border-brand-blue/40"
                            >
                              {openLabel}
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          </div>
                        </div>

                        {isPreviewing && previewUrl && (
                          <div className="border-t border-line bg-black">
                            <iframe
                              src={previewUrl}
                              title={`Aperçu — ${res.label}`}
                              loading="lazy"
                              className="aspect-[16/9] max-h-[360px] w-full border-0"
                              allow="autoplay"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky footer actions */}
        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface/70 px-5 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-2.5 sm:px-6">
          {hasGoogleForm && (
            <a
              href={PROJECT_CONTACT.googleFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-btn-secondary w-full justify-center sm:w-auto"
            >
              Candidater via le formulaire
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
          <a
            href={buildWhatsAppUrl(waMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="hub-btn-blue w-full justify-center sm:w-auto"
          >
            Participer sur WhatsApp
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
};
