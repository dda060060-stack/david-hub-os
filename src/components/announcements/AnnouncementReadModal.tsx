import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Maximize2, X } from 'lucide-react';
import { Announcement } from '../../types';
import { isSafeHttpsUrl, resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual, formatFullDate } from './helpers';

interface AnnouncementReadModalProps {
  item: Announcement | null;
  onClose: () => void;
}

/** Safely converts **bold** segments into React <strong> elements without dangerouslySetInnerHTML. */
function renderBoldSegments(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-fg-strong">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const AnnouncementReadModal: React.FC<AnnouncementReadModalProps> = ({ item, onClose }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setLightboxOpen(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, lightboxOpen, onClose]);

  if (!item || typeof document === 'undefined') return null;

  const src = resolveThumbnailSrc(item.thumbnailUrl);

  return createPortal(
    <>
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
          className="relative flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[560px] flex-col overflow-hidden rounded-[20px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:w-full"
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

          {/* Compact image header with blurred backdrop copy + click-to-zoom lightbox */}
          {src && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Agrandir l’image"
              className="group relative h-[190px] w-full shrink-0 cursor-zoom-in overflow-hidden border-b border-line bg-[#111113] text-left sm:h-[220px]"
            >
              <img
                src={src}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
              />
              <div className="relative z-10 h-full w-full p-2">
                <AnnouncementVisual
                  src={src}
                  alt={item.title}
                  category={item.category}
                  fit="contain"
                />
              </div>
              <span className="pointer-events-none absolute bottom-2.5 right-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[10px] text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                <Maximize2 className="h-3 w-3" />
                Agrandir
              </span>
            </button>
          )}

          {/* Internally scrollable body with thin scrollbar */}
          <div className="modal-scroll flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span className="hub-chip-blue">{item.category}</span>
                {item.pinned && <span className="hub-chip-solid">À la une</span>}
                <span className="font-mono text-[11px] text-fg-subtle">
                  {formatFullDate(item.createdAt)}
                </span>
              </div>

              <h2 className="break-words font-display text-xl font-extrabold leading-snug tracking-tight text-fg-strong sm:text-2xl">
                {item.title}
              </h2>

              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-fg-muted">
                {renderBoldSegments(item.content)}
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
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && src && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/92 p-4 backdrop-blur-md animate-fade-in"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu plein écran"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Fermer l’aperçu"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:bg-black/90"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={src}
            alt={item.title}
            onClick={(e) => e.stopPropagation()}
            className="mx-auto max-h-[80dvh] w-auto max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>,
    document.body
  );
};
