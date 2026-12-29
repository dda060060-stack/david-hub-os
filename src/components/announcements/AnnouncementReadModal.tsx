import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, X } from 'lucide-react';
import { Announcement } from '../../types';
import { isSafeHttpsUrl, resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual, formatFullDate } from './helpers';

interface AnnouncementReadModalProps {
  item: Announcement | null;
  onClose: () => void;
}

export const AnnouncementReadModal: React.FC<AnnouncementReadModalProps> = ({ item, onClose }) => {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, onClose]);

  if (!item || typeof document === 'undefined') return null;

  const src = resolveThumbnailSrc(item.thumbnailUrl);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-fade-in sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        className="relative flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[20px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618]"
      >
        {/* Always-visible contrasted close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#18181B] shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-white/15 dark:bg-[#161618]/90 dark:text-white dark:hover:bg-[#222226]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Compact contained image header (never crops logos/flyers) */}
        {src && (
          <div className="relative h-[180px] w-full shrink-0 overflow-hidden border-b border-line bg-[#F0ECE4] dark:bg-[#111113] sm:h-[210px]">
            <AnnouncementVisual
              src={src}
              alt={item.title}
              category={item.category}
              fit="contain"
              className="p-2"
            />
          </div>
        )}

        {/* Internally scrollable content body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className="hub-chip-blue">{item.category}</span>
              {item.pinned && <span className="hub-chip-solid">À la une</span>}
              <span className="font-mono text-[11px] text-fg-subtle">
                {formatFullDate(item.createdAt)}
              </span>
            </div>

            <h2 className="font-display text-xl font-extrabold leading-snug tracking-tight text-fg-strong sm:text-2xl">
              {item.title}
            </h2>

            <p className="whitespace-pre-line text-sm leading-relaxed text-fg-muted">
              {item.content}
            </p>
          </div>
        </div>

        {/* Sticky footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-surface/60 px-5 py-3.5 sm:px-6">
          <span className="font-mono text-[11px] text-fg-subtle">
            {item.authorName || 'Hub TechGenie'}
          </span>
          {item.linkUrl && isSafeHttpsUrl(item.linkUrl) && (
            <a
              href={item.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hub-btn-blue px-4 py-1.5 text-xs"
            >
              Ouvrir le lien
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
