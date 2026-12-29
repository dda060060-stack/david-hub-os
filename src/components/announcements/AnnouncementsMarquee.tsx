import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Announcement } from '../../types';
import { resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual, formatFullDate } from './helpers';

interface AnnouncementsMarqueeProps {
  items: Announcement[];
  variant?: 'compact' | 'showcase';
  onRead: (item: Announcement) => void;
}

interface MarqueeRowProps {
  items: Announcement[];
  reverse?: boolean;
  onRead: (item: Announcement) => void;
}

const MarqueeRow: React.FC<MarqueeRowProps> = ({ items, reverse = false, onRead }) => {
  // Ensure at least 8 cards per half-track so wide screens (1920px+) never show gaps
  const repeats = Math.max(2, Math.ceil(8 / items.length));
  const halfTrack: Announcement[] = [];
  for (let r = 0; r < repeats; r++) {
    halfTrack.push(...items);
  }
  const fullTrack = [...halfTrack, ...halfTrack];

  return (
    <div className="marquee-mask group/marquee relative overflow-hidden py-2">
      <div
        className={`flex items-center gap-3.5 ${
          reverse ? 'animate-marquee-x-reverse' : 'animate-marquee-x'
        }`}
      >
        {fullTrack.map((item, idx) => {
          const src = resolveThumbnailSrc(item.thumbnailUrl);
          return (
            <div
              key={`${item.id}-${idx}`}
              style={{ animationDelay: `${(idx % 6) * 0.45}s` }}
              className="animate-marquee-bob shrink-0"
            >
              <button
                type="button"
                onClick={() => onRead(item)}
                className="card-sheen group/card relative h-[126px] w-[220px] overflow-hidden rounded-2xl border border-black/10 bg-[#101012] text-left shadow-sm transition-all duration-300 group-hover/marquee:scale-[0.98] group-hover/marquee:opacity-65 hover:!z-20 hover:!-translate-y-1.5 hover:!scale-[1.05] hover:!opacity-100 hover:shadow-xl hover:ring-2 hover:ring-brand-blue/70 dark:border-white/10 sm:h-[144px] sm:w-[260px]"
              >
                {/* Blurred ambient copy behind main image */}
                {src && (
                  <img
                    src={src}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md"
                  />
                )}

                <div className="relative z-0 h-full w-full">
                  <AnnouncementVisual
                    src={src}
                    alt={item.title}
                    category={item.category}
                    fit="cover"
                    imgClassName="transition-transform duration-500 ease-koda-out group-hover/card:scale-105"
                  />
                </div>

                {/* Readability scrim + modern overlay */}
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/30 to-transparent p-3">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-brand-blue px-2 py-0.5 font-mono text-[9px] font-semibold uppercase leading-none text-white">
                          {item.category}
                        </span>
                        <span className="truncate font-mono text-[9px] text-white/75">
                          {formatFullDate(item.createdAt)}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-xs font-semibold text-white">
                        {item.title}
                      </p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-white/80 transition-transform duration-200 group-hover/card:-translate-y-0.5 group-hover/card:translate-x-0.5 group-hover/card:text-white" />
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AnnouncementsMarquee: React.FC<AnnouncementsMarqueeProps> = ({
  items,
  variant = 'compact',
  onRead,
}) => {
  const withImages = items.filter((it) => Boolean(resolveThumbnailSrc(it.thumbnailUrl)));
  if (withImages.length < 2) return null;

  const showDoubleRow = variant === 'showcase' && withImages.length >= 3;
  const shiftedImages =
    showDoubleRow ? [...withImages.slice(1), withImages[0]] : withImages;

  return (
    <div className="space-y-2">
      {/* Minimal header bar with pulsing blue dot */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-blue opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-blue" />
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-fg-muted">
            À la une en images
          </span>
        </div>
        <span className="hidden font-mono text-[10px] text-fg-subtle sm:inline">
          Survoler pour explorer
        </span>
      </div>

      {/* Infinite Ribbon(s) */}
      <div className="space-y-1">
        <MarqueeRow items={withImages} onRead={onRead} />
        {showDoubleRow && (
          <MarqueeRow items={shiftedImages} reverse onRead={onRead} />
        )}
      </div>
    </div>
  );
};
