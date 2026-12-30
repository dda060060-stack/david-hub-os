import React, { useState } from 'react';
import {
  Cpu,
  Edit3,
  FileText,
  Maximize2,
  Sun,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { CgeProject } from '../../types';

interface ProjectBentoCardProps {
  project: CgeProject;
  colSpanClass: string;
  isAdmin: boolean;
  onOpen: (project: CgeProject) => void;
  onEdit?: (project: CgeProject) => void;
  onDelete?: (project: CgeProject) => void;
  onToggleVisibility?: (project: CgeProject) => void;
}

function getDomainIcon(domain?: string, title?: string) {
  const hay = `${domain ?? ''} ${title ?? ''}`.toLowerCase();
  if (hay.includes('solaire') || hay.includes('énergie') || hay.includes('energie') || hay.includes('pv')) {
    return Sun;
  }
  if (hay.includes('automat') || hay.includes('robot') || hay.includes('arduino') || hay.includes('pcb')) {
    return Cpu;
  }
  if (hay.includes('électr') || hay.includes('electr') || hay.includes('puissance') || hay.includes('réseau')) {
    return Zap;
  }
  return Wrench;
}

/**
 * Returns balanced desktop grid column spans so the last row never leaves an empty orphan slot.
 * 1: 12
 * 2: 6 + 6
 * 3: 4 + 4 + 4
 * 4: 8 + 4, 6 + 6
 * 5+: repeating rhythm 8+4, 4+4+4, 6+6 (tail-balanced)
 */
export function getBentoColSpanClass(count: number, index: number): string {
  if (count <= 1) return 'md:col-span-2 lg:col-span-12 min-h-[260px]';
  if (count === 2) return 'md:col-span-1 lg:col-span-6';
  if (count === 3) return 'md:col-span-1 lg:col-span-4';
  if (count === 4) {
    if (index === 0) return 'md:col-span-2 lg:col-span-8';
    if (index === 1) return 'md:col-span-2 lg:col-span-4';
    return 'md:col-span-1 lg:col-span-6';
  }

  // For 5+, pack into rows: 8+4, 4+4+4, 6+6, balancing final remainder cleanly
  const r = count % 7;
  const fullBlocksEnd = count - r;
  if (index < fullBlocksEnd) {
    const pos = index % 7;
    if (pos === 0) return 'md:col-span-2 lg:col-span-8';
    if (pos === 1) return 'md:col-span-2 lg:col-span-4';
    if (pos >= 2 && pos <= 4) return 'md:col-span-1 lg:col-span-4';
    return 'md:col-span-1 lg:col-span-6';
  }

  const tailIdx = index - fullBlocksEnd;
  if (r === 1) return 'md:col-span-2 lg:col-span-12';
  if (r === 2) return 'md:col-span-1 lg:col-span-6';
  if (r === 3) return 'md:col-span-1 lg:col-span-4';
  if (r === 4) {
    if (tailIdx === 0) return 'md:col-span-2 lg:col-span-8';
    if (tailIdx === 1) return 'md:col-span-2 lg:col-span-4';
    return 'md:col-span-1 lg:col-span-6';
  }
  if (r === 5) {
    if (tailIdx === 0) return 'md:col-span-2 lg:col-span-8';
    if (tailIdx === 1) return 'md:col-span-2 lg:col-span-4';
    return 'md:col-span-1 lg:col-span-4';
  }
  // r === 6
  return 'md:col-span-1 lg:col-span-4';
}

export const ProjectBentoCard: React.FC<ProjectBentoCardProps> = ({
  project,
  colSpanClass,
  isAdmin,
  onOpen,
  onEdit,
  onDelete,
  onToggleVisibility,
}) => {
  const [imgError, setImgError] = useState(false);
  const DomainIcon = getDomainIcon(project.domain, project.title);
  const hasValidImage = Boolean(project.imageUrl && project.imageUrl.trim() && !imgError);
  const isCompleted = project.status === 'termine';
  const isDraft = project.visibility === 'draft';
  const isUnsetVisibility = !project.visibility;
  const excerpt = project.summary?.trim() || project.description;
  const resourcesCount =
    (project.resources?.length ?? 0) +
    (!project.resources?.length && project.demoUrl ? 1 : 0);

  return (
    <article
      className={`group relative overflow-hidden rounded-2xl border border-line bg-[#060f1c] transition-all duration-500 ease-koda-out hover:border-brand-blue/50 sm:rounded-3xl ${colSpanClass}`}
    >
      {/* Clickable full-card trigger */}
      <button
        type="button"
        onClick={() => onOpen(project)}
        aria-label={`Voir le projet ${project.title}`}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue"
      />

      {/* Visual layer (real image or refined blueprint fallback) */}
      {hasValidImage ? (
        <img
          src={project.imageUrl}
          alt={project.title}
          onError={() => setImgError(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-koda-out group-hover:scale-105"
        />
      ) : (
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#060f1c] via-[#040a14] to-[#02060d] transition-transform duration-700 ease-koda-out group-hover:scale-105"
          aria-hidden="true"
        >
          {/* Fine 48px blueprint grid */}
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />
          {/* Subtle octagonal geometric watermark */}
          <svg
            viewBox="0 0 120 120"
            fill="none"
            className="absolute -right-6 -top-6 h-44 w-44 text-white opacity-[0.10]"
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
      )}

      {/* Readable bottom gradient scrim */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
        aria-hidden="true"
      />

      {/* Hover blur veil + centered pill ("Voir le projet") */}
      <div
        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25 opacity-0 backdrop-blur-[2px] transition-all duration-500 ease-koda-out group-hover:opacity-100"
        aria-hidden="true"
      >
        <span className="inline-flex translate-y-2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0d0b08] shadow-lg transition-transform duration-500 ease-koda-out group-hover:translate-y-0">
          <Maximize2 className="h-3.5 w-3.5" />
          Voir le projet
        </span>
      </div>

      {/* Top-right expand icon + discreet admin controls */}
      <div className="pointer-events-none absolute right-3.5 top-3.5 z-30 flex items-center gap-1.5">
        {isAdmin && onEdit && onDelete && (
          <div className="pointer-events-auto flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
            {onToggleVisibility && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(project);
                }}
                className="rounded-full border border-white/25 bg-black/75 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm transition-colors hover:bg-brand-blue hover:border-brand-blue"
              >
                {project.visibility === 'published' ? 'Passer en brouillon' : 'Publier'}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(project);
              }}
              aria-label={`Modifier ${project.title}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/90"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(project);
              }}
              aria-label={`Supprimer ${project.title}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white/90 backdrop-blur-sm transition-colors hover:border-danger/60 hover:bg-danger/80"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity duration-500 lg:group-hover:opacity-100"
          aria-hidden="true"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </span>
      </div>

      {/* Bottom caption content */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-5 transition-transform duration-500 ease-koda-out group-hover:-translate-y-1 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white backdrop-blur-sm">
            <DomainIcon className="h-3.5 w-3.5" />
          </span>
          <span
            className={
              isCompleted
                ? 'inline-flex items-center rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-white backdrop-blur-sm'
                : 'inline-flex items-center rounded-full bg-brand-blue px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white'
            }
          >
            {isCompleted ? 'Réalisé' : project.status === 'pause' ? 'En pause' : 'En cours'}
          </span>
          {isAdmin && (isDraft || isUnsetVisibility) && (
            <span className="inline-flex items-center rounded-full border border-white/30 bg-black/75 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
              {isDraft ? 'BROUILLON' : 'SANS STATUT'}
            </span>
          )}
          {project.domain && (
            <span className="font-mono text-[10px] uppercase tracking-wider text-white/75">
              {project.domain}
            </span>
          )}
          {resourcesCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 font-mono text-[10px] text-white/85 backdrop-blur-sm">
              <FileText className="h-2.5 w-2.5" />
              {resourcesCount} {resourcesCount > 1 ? 'docs' : 'doc'}
            </span>
          )}
        </div>

        <h3 className="font-display mt-3 text-lg font-bold leading-snug tracking-tight text-white sm:text-xl">
          {project.title}
        </h3>

        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/75 sm:text-sm">
          {excerpt}
        </p>
      </div>
    </article>
  );
};
