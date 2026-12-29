import React from 'react';
import { Announcement } from '../../types';
import { resolveThumbnailSrc } from '../../utils/imageUpload';
import { AnnouncementVisual, formatFullDate, getDateParts } from './helpers';

interface AnnouncementsRecentGridProps {
  items: Announcement[];
  variant: 'bento' | 'row';
  onRead: (item: Announcement) => void;
}

export const AnnouncementsRecentGrid: React.FC<AnnouncementsRecentGridProps> = ({
  items,
  variant,
  onRead,
}) => {
  if (items.length === 0) return null;

  if (variant === 'row') {
    const rowItems = items.slice(0, 3);
    const gridColsClass =
      rowItems.length === 1
        ? 'grid-cols-1'
        : rowItems.length === 2
          ? 'grid-cols-1 md:grid-cols-2'
          : 'grid-cols-1 md:grid-cols-3';
    return (
      <div className={`grid gap-3 ${gridColsClass}`}>
        {rowItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onRead(item)}
            className="hub-card group flex flex-col overflow-hidden text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong"
          >
            <div className="relative h-[120px] w-full overflow-hidden bg-[#101012]">
              <AnnouncementVisual
                src={resolveThumbnailSrc(item.thumbnailUrl)}
                alt={item.title}
                category={item.category}
                imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
              />
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hub-chip-blue px-2 py-0.5 text-[9px]">{item.category}</span>
                <span className="font-mono text-[10px] text-fg-subtle">
                  {formatFullDate(item.createdAt)}
                </span>
              </div>
              <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg-strong transition-colors group-hover:text-brand-blue">
                {item.title}
              </h3>
            </div>
          </button>
        ))}
      </div>
    );
  }

  // Compact Bento variant for AnnouncementsModule
  const mainItem = items[0];
  const sideItems = items.slice(1, 4);
  const mainParts = getDateParts(mainItem.createdAt);

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Main Feature Card (compact fixed height) */}
      <button
        type="button"
        onClick={() => onRead(mainItem)}
        className="group relative aspect-[16/9] max-h-[200px] w-full overflow-hidden rounded-[20px] border border-line bg-[#101012] text-left transition-transform duration-300 hover:-translate-y-0.5 lg:col-span-7 lg:aspect-auto lg:h-[272px] lg:max-h-none"
      >
        <AnnouncementVisual
          src={resolveThumbnailSrc(mainItem.thumbnailUrl)}
          alt={mainItem.title}
          category={mainItem.category}
          imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-end gap-3 p-4 sm:p-5">
          <div className="shrink-0 leading-none text-white">
            <span className="font-display block text-2xl font-extrabold tabular-nums sm:text-3xl">
              {mainParts.day}
            </span>
            <span className="mt-0.5 block font-mono text-[9px] uppercase text-white/80">
              {mainParts.monthYear}
            </span>
          </div>
          <div className="min-w-0 space-y-1">
            <span className="hub-chip-blue">{mainItem.category}</span>
            <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-white sm:text-lg">
              {mainItem.title}
            </h3>
          </div>
        </div>
      </button>

      {/* Side Stacked Horizontal Compact Cards */}
      <div className="grid grid-cols-1 gap-3 lg:col-span-5">
        {sideItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onRead(item)}
            className="hub-card group flex h-[84px] overflow-hidden text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong"
          >
            <div className="w-[100px] shrink-0 overflow-hidden bg-[#101012] sm:w-[116px]">
              <AnnouncementVisual
                src={resolveThumbnailSrc(item.thumbnailUrl)}
                alt={item.title}
                category={item.category}
                imgClassName="transition-transform duration-500 ease-koda-out group-hover:scale-105"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-3">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-blue px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                  {item.category}
                </span>
                <span className="truncate font-mono text-[10px] text-fg-subtle">
                  {formatFullDate(item.createdAt)}
                </span>
              </div>
              <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-fg-strong transition-colors group-hover:text-brand-blue sm:text-[13px]">
                {item.title}
              </h3>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
