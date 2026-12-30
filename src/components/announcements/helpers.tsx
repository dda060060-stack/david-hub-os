import React, { useEffect, useState } from 'react';
import { Announcement, AnnouncementCategory } from '../../types';

export function parseAnnouncementDate(val: Announcement['createdAt']): Date | null {
  if (!val) return null;
  let d: Date | null = null;
  if (typeof val === 'string') d = new Date(val);
  else if (typeof val === 'object' && 'toDate' in val && typeof val.toDate === 'function') {
    d = val.toDate();
  }
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function formatFullDate(val: Announcement['createdAt']): string {
  const date = parseAnnouncementDate(val);
  if (!date) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getDateParts(val: Announcement['createdAt']): { day: string; monthYear: string } {
  const date = parseAnnouncementDate(val);
  if (!date) return { day: '—', monthYear: '' };
  const day = String(date.getDate()).padStart(2, '0');
  const monthYear = new Intl.DateTimeFormat('fr-FR', {
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
  return { day, monthYear };
}

/** Strips inline Markdown markers (**, *, __, _) for plain-text card excerpts. */
export function stripMarkdownInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/(^|\s)_(.+?)_(?=\s|$|[.,;:!?])/g, '$1$2')
    .replace(/\*\*|__/g, '')
    .replace(/^[#>*•-]+\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getExcerpt(text: string, max = 140): string {
  const clean = stripMarkdownInline(text);
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trimEnd()}…`;
}

interface AnnouncementVisualProps {
  src: string | null;
  alt: string;
  category: AnnouncementCategory;
  className?: string;
  imgClassName?: string;
  kenBurns?: boolean;
  fit?: 'cover' | 'contain';
}

export const AnnouncementVisual: React.FC<AnnouncementVisualProps> = ({
  src,
  alt,
  category,
  className = '',
  imgClassName = '',
  kenBurns = false,
  fit = 'cover',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#101012] ${className}`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <span className="font-display relative z-10 select-none px-2 text-center text-lg font-black uppercase tracking-tight text-white/15 sm:text-2xl">
          {category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`h-full w-full ${
        fit === 'contain' ? 'object-contain' : 'object-cover object-center'
      } ${kenBurns ? 'animate-kenburns' : ''} ${imgClassName} ${className}`}
    />
  );
};
