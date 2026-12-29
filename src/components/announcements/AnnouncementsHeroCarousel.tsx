import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Edit3, Pin, Trash2 } from 'lucide-react';
import { Announcement } from '../../types';
import { resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual, formatFullDate, getExcerpt } from './helpers';

interface AnnouncementsHeroCarouselProps {
  items: Announcement[];
  paused?: boolean;
  compact?: boolean;
  isAdmin?: boolean;
  onRead: (item: Announcement) => void;
  onEdit?: (item: Announcement) => void;
  onDelete?: (id: string) => void;
}

export const AnnouncementsHeroCarousel: React.FC<AnnouncementsHeroCarouselProps> = ({
  items,
  paused = false,
  compact = false,
  isAdmin = false,
  onRead,
  onEdit,
  onDelete,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (heroIdx >= items.length) setHeroIdx(0);
  }, [items.length, heroIdx]);

  useEffect(() => {
    if (items.length <= 1 || hovered || paused) return;
    const id = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % items.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [items.length, hovered, paused]);

  const heroItem = items[heroIdx] ?? null;
  if (!heroItem) return null;

  const heroSrc = resolveThumbnailSrc(heroItem.thumbnailUrl);
  const heightClass = compact
    ? 'h-[220px] sm:h-[250px]'
    : 'h-[230px] sm:h-[260px] lg:h-[285px]';

  return (
    <section
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative overflow-hidden rounded-[20px] border border-line bg-[#0B0B0D]"
    >
      <div className={`relative w-full ${heightClass}`}>
        <div key={heroItem.id} className="absolute inset-0 z-0">
          <AnnouncementVisual
            src={heroSrc}
            alt={heroItem.title}
            category={heroItem.category}
            kenBurns={Boolean(heroSrc)}
          />
        </div>

        {/* Reinforced dual dark readability scrim (z-10) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/90 via-black/55 to-black/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 hidden bg-gradient-to-r from-black/80 via-black/45 to-transparent sm:block"
        />

        {/* Optional Admin quick actions */}
        {isAdmin && (onEdit || onDelete) && (
          <div className="absolute right-3 top-3 z-30 flex items-center gap-1.5">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(heroItem)}
                className="rounded-full bg-black/60 p-1.5 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
                title="Modifier"
                aria-label="Modifier l’annonce à la une"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(heroItem.id)}
                className="rounded-full bg-black/60 p-1.5 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
                title="Supprimer"
                aria-label="Supprimer l’annonce à la une"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Crisp white text layer strictly above scrim (z-20, opacity-100) */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col justify-end gap-3 p-4 opacity-100 sm:p-6">
          <div key={heroItem.id} className="max-w-xl space-y-2 animate-hero-text-in">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hub-chip-blue">{heroItem.category}</span>
              {heroItem.pinned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-white">
                  <Pin className="h-2.5 w-2.5" />
                  À la une
                </span>
              )}
              <span className="font-mono text-[11px] font-medium text-white/90">
                {formatFullDate(heroItem.createdAt)}
              </span>
            </div>

            <h2 className="font-display line-clamp-2 text-lg font-extrabold leading-tight tracking-tight text-white sm:text-2xl">
              {heroItem.title}
            </h2>

            <p className="hidden line-clamp-2 text-xs leading-relaxed text-white/85 sm:block sm:text-sm">
              {getExcerpt(heroItem.content, 130)}
            </p>

            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => onRead(heroItem)}
                className="hub-btn-blue px-4 py-1.5 text-xs"
              >
                Lire l’annonce
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {items.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {items.map((it, idx) => {
                const active = idx === heroIdx;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-brand-blue text-white'
                        : 'bg-black/45 text-white/85 hover:bg-black/70 hover:text-white'
                    }`}
                  >
                    <span className="block max-w-[140px] truncate">{it.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
