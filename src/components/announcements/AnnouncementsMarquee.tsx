import React from 'react';
import { Announcement } from '../../types';
import { resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual } from './helpers';

interface AnnouncementsMarqueeProps {
  items: Announcement[];
  thin?: boolean;
  onRead: (item: Announcement) => void;
}

export const AnnouncementsMarquee: React.FC<AnnouncementsMarqueeProps> = ({
  items,
  thin = false,
  onRead,
}) => {
  const withImages = items.filter((it) => Boolean(resolveThumbnailSrc(it.thumbnailUrl)));
  if (withImages.length < 2) return null;

  const sizeClass = thin
    ? 'h-[76px] w-[140px] sm:h-[88px] sm:w-[172px]'
    : 'h-[96px] w-[160px] sm:h-[112px] sm:w-[196px]';

  return (
    <div className="relative overflow-hidden">
      <div className="animate-marquee-x gap-3">
        {[...withImages, ...withImages].map((item, idx) => (
          <button
            key={`${item.id}-${idx}`}
            type="button"
            onClick={() => onRead(item)}
            className={`group relative shrink-0 overflow-hidden rounded-xl border border-line bg-[#101012] ${sizeClass}`}
          >
            <AnnouncementVisual
              src={resolveThumbnailSrc(item.thumbnailUrl)}
              alt={item.title}
              category={item.category}
              imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/20 to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <p className="line-clamp-2 text-left text-[11px] font-semibold text-white">
                {item.title}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
