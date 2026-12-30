import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Cpu,
  FolderOpen,
  Megaphone,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { Announcement, TabId } from '../types';
import { formatLongDate } from '../utils/date';
import { SpotlightCard } from './SpotlightCard';
import { RevealOnScroll } from './RevealOnScroll';
import { OFFICIAL_SOCIALS } from '../config/socials';
import { TasksBubble } from './TasksBubble';
import { BrandLogoAnimated } from './BrandLogoAnimated';
import { useAnnouncements } from '../hooks/useAnnouncements';
import { AnnouncementsHeroCarousel } from './announcements/AnnouncementsHeroCarousel';
import { AnnouncementsRecentGrid } from './announcements/AnnouncementsRecentGrid';
import { AnnouncementsMarquee } from './announcements/AnnouncementsMarquee';
import { AnnouncementReadModal } from './announcements/AnnouncementReadModal';

interface DashboardProps {
  onNavigate: (tab: TabId) => void;
}

const QUICK_ACCESS_CARDS: {
  id: TabId;
  title: string;
  subtitle: string;
  description: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'resources',
    title: 'Ressources',
    subtitle: 'Bibliothèque',
    description: 'Cours PDF, projets électroniques, schémas techniques et tutoriels vidéo.',
    Icon: FolderOpen,
  },
  {
    id: 'announcements',
    title: 'Annonces',
    subtitle: 'Actualités',
    description: 'Mises à jour, informations importantes et événements en temps réel.',
    Icon: Megaphone,
  },
  {
    id: 'sync',
    title: 'Planning',
    subtitle: 'Organisation',
    description:
      'Organisez votre semaine et trouvez vite une date commune pour vos rencontres ou événements.',
    Icon: CalendarDays,
  },
  {
    id: 'cge',
    title: 'Projet Génie Électrique',
    subtitle: 'Projets',
    description: 'Projets en cours, réalisations techniques et collaboration ouverte.',
    Icon: Cpu,
  },
];

const HERO_SCENE_DURATION_MS = 6500;

const HERO_SCENES = [
  {
    id: 'collab',
    label: 'Collaboration',
    src: '/assets/hero/scene-collab.webp',
    motion: 'hero-kenburns-a',
  },
  {
    id: 'lab',
    label: 'Laboratoire',
    src: '/assets/hero/scene-lab.webp',
    motion: 'hero-kenburns-b',
  },
  {
    id: 'grid',
    label: 'Réseaux électriques',
    src: '/assets/hero/scene-grid.webp',
    motion: 'hero-kenburns-a',
  },
  {
    id: 'classroom',
    label: 'Salle de cours',
    src: '/assets/hero/scene-classroom.webp',
    motion: 'hero-kenburns-b',
  },
] as const;

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [now, setNow] = useState(() => Date.now());
  const { announcements } = useAnnouncements();
  const [readingItem, setReadingItem] = useState<Announcement | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [sceneIndex, setSceneIndex] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [failedScenes, setFailedScenes] = useState<Record<string, boolean>>({});
  const [preloadOthers, setPreloadOthers] = useState(false);

  // Gently preload secondary scenes after initial paint
  useEffect(() => {
    const id = window.setTimeout(() => setPreloadOthers(true), 900);
    return () => window.clearTimeout(id);
  }, []);

  // Pause rotation when browser tab is hidden
  useEffect(() => {
    const onVisibility = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const activeScenes = useMemo(
    () => HERO_SCENES.filter((s) => !failedScenes[s.id]),
    [failedScenes]
  );

  // Auto-rotate hero scenes every 6.5s (skipping any missing/failed image)
  useEffect(() => {
    if (heroHovered || !tabVisible || activeScenes.length <= 1) return;
    const id = window.setInterval(() => {
      setSceneIndex((prev) => (prev + 1) % activeScenes.length);
    }, HERO_SCENE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [heroHovered, tabVisible, activeScenes.length]);

  const safeSceneIndex = activeScenes.length > 0 ? sceneIndex % activeScenes.length : 0;
  const currentScene = activeScenes[safeSceneIndex] ?? null;

  const handleSceneError = (sceneId: string) => {
    setFailedScenes((prev) => (prev[sceneId] ? prev : { ...prev, [sceneId]: true }));
  };

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 16, y: ny * 10 });
  };

  const resetHeroParallax = () => setParallax({ x: 0, y: 0 });

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const currentDate = new Date(now);

  const featuredAnnouncements = useMemo(() => {
    const pinnedList = announcements.filter((a) => a.pinned);
    return (pinnedList.length > 0 ? pinnedList : announcements).slice(0, 4);
  }, [announcements]);

  return (
    <div className="space-y-10 pb-12 animate-appear">
      {/* Hero Section */}
      <section className="space-y-6 border-b border-line pb-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-w-2xl">
            <p className="hero-stagger-1 font-mono text-xs uppercase tracking-widest text-fg-subtle">
              {formatLongDate(currentDate)}
            </p>
            <h1 className="hero-stagger-2 font-display mt-3 text-[clamp(2rem,1.2rem+3vw,3.75rem)] font-extrabold leading-[0.95] tracking-[-0.03em] text-fg-strong">
              Apprendre. Collaborer. Avancer.
            </h1>
            <p className="hero-stagger-3 mt-4 max-w-[56ch] text-base leading-relaxed text-fg-muted sm:text-lg">
              Portail Hub TechGenie — ressources techniques, annonces, planification de rencontres
              &amp; événements et Projet Génie Électrique.
            </p>
          </div>
          <div className="hero-stagger-3 flex shrink-0 flex-wrap items-center gap-2">
            <button type="button" onClick={() => onNavigate('sync')} className="hub-btn-blue">
              <CalendarDays className="h-4 w-4" />
              Planning
            </button>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="hub-btn-secondary"
            >
              Ressources
            </button>
          </div>
        </div>

        {/* Official Social Links */}
        <div className="hero-stagger-3 flex flex-wrap items-center gap-2">
          {OFFICIAL_SOCIALS.map(({ id, label, url, Icon }) => (
            <a
              key={id}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="pill-koda inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
              <ArrowUpRight className="h-3 w-3 opacity-60" />
            </a>
          ))}
        </div>

        {/* Official Hub TechGenie Animated HTML/SVG Hero Banner with 4 Cinematic Scenes */}
        <div className="hero-stagger-4 w-full space-y-2.5">
          <div
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={() => {
              resetHeroParallax();
              setHeroHovered(false);
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHeroHovered(true);
            }}
            className="hero-banner-bg isolate relative flex aspect-[16/9] min-h-[190px] w-full items-center overflow-hidden rounded-2xl border border-line px-4 py-4 sm:aspect-auto sm:min-h-[250px] sm:px-10 sm:py-8 lg:max-h-[290px] lg:px-14"
          >
          {/* z-0: Cinematic engineering scenes stack (Ken Burns + cross-fade) */}
          <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
            {activeScenes.map((scene, idx) => {
              const shouldRender = idx === 0 || preloadOthers || idx === safeSceneIndex;
              if (!shouldRender) return null;
              const isActive = idx === safeSceneIndex;
              return (
                <img
                  key={scene.id}
                  src={scene.src}
                  alt=""
                  aria-hidden="true"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  fetchPriority={idx === 0 ? 'high' : 'low'}
                  onError={() => handleSceneError(scene.id)}
                  className={`absolute inset-0 h-full w-full object-cover object-right transition-opacity duration-[1400ms] ease-in-out ${
                    isActive ? `opacity-100 ${scene.motion}` : 'opacity-0'
                  }`}
                />
              );
            })}
          </div>

          {/* z-10: Calibrated midnight-blue scrim (readable left, bright open scene right) */}
          <div
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#02060d]/90 via-[#04101f]/58 to-transparent sm:from-[#02060d]/92 sm:via-[#04101f]/65 sm:to-[#051427]/20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#02060d]/35 via-transparent to-[#02060d]/40"
            aria-hidden="true"
          />

          {/* z-20: Technical overlay (lightened blueprint grid, PCB traces, subtle watermark) */}
          <div
            className="hero-banner-grid pointer-events-none absolute inset-0 z-20 opacity-20"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 1200 320"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            aria-hidden="true"
          >
            <g stroke="#0EA5E9" strokeOpacity="0.22" strokeWidth="1.2">
              <path d="M0 78 H110 L146 114 H206" />
              <circle cx="210" cy="114" r="3" />
              <path d="M1200 242 H1040 L1004 206 H940" />
              <circle cx="936" cy="206" r="3" />
            </g>
            <g stroke="#F97316" strokeOpacity="0.22" strokeWidth="1.2">
              <path d="M1200 62 H1010 L974 98 H914" />
              <circle cx="910" cy="98" r="3" />
              <path d="M0 258 H160 L196 222 H260" />
              <circle cx="264" cy="222" r="3" />
            </g>
          </svg>

          {/* Subtle watermark on the right (kept visible on mobile too, isolated inside banner) */}
          <div
            className="pointer-events-none absolute -right-5 top-1/2 z-20 -translate-y-1/2 opacity-[0.14] sm:-right-10 sm:opacity-[0.16]"
            style={{
              transform: `translate3d(${parallax.x}px, calc(-50% + ${parallax.y}px), 0)`,
              transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            aria-hidden="true"
          >
            <img
              src="/assets/brand/logo-mark.png"
              alt=""
              className="h-32 w-32 object-contain sm:h-56 sm:w-56 lg:h-72 lg:w-72"
            />
          </div>

          {/* Subtle top dual-brand accent hairline (blue + orange signature) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex h-[2.5px]">
            <div className="h-full w-2/3 bg-[#0EA5E9]" />
            <div className="h-full w-1/3 bg-[#F97316]" />
          </div>

          {/* z-30: Foreground brand lockup (unified horizontal layout on all viewports) */}
          <div className="relative z-30 flex w-full max-w-full flex-row items-center gap-2.5 text-left sm:max-w-[78%] sm:gap-7">
            <BrandLogoAnimated
              variant="color"
              className="h-12 w-12 shrink-0 sm:h-28 sm:w-28 lg:h-32 lg:w-32"
              alt="Logo officiel Hub TechGenie"
            />

            {/* Vertical animated divider with blue & orange terminal dots */}
            <div className="relative flex h-14 w-2.5 shrink-0 items-center justify-center sm:h-24 sm:w-4">
              <span className="hero-divider-line block h-full w-[1.5px] bg-white/35" />
              <span className="absolute top-0 h-1.5 w-1.5 rounded-full bg-[#0EA5E9] sm:h-2 sm:w-2" />
              <span className="absolute bottom-0 h-1.5 w-1.5 rounded-full bg-[#F97316] sm:h-2 sm:w-2" />
            </div>

            {/* Staggered typography lockup */}
            <div className="min-w-0 max-w-full">
              <div className="font-display flex flex-nowrap items-baseline justify-start whitespace-nowrap text-[clamp(1.3rem,5.2vw,3.5rem)] font-extrabold leading-none tracking-[-0.03em]">
                <span className="hero-word-1 hero-title-shimmer">Hub</span>
                <span className="hero-word-2 ml-[0.2em] text-[#0EA5E9]">Tech</span>
                <span className="hero-word-3 hero-title-shimmer">Genie</span>
              </div>

              {/* Dual accent bars */}
              <div className="mt-1.5 flex items-center justify-start gap-1.5 sm:mt-3 sm:gap-2">
                <span className="hero-dash-orange h-[2.5px] w-10 rounded-full bg-[#F97316] sm:h-[3px] sm:w-14" />
                <span className="hero-dash-blue h-[2.5px] w-6 rounded-full bg-[#0EA5E9] sm:h-[3px] sm:w-8" />
              </div>

              {/* Strict 2 balanced lines on mobile (never 4 wrapped lines) */}
              <p className="hero-sub-1 mt-1.5 font-mono text-[8px] font-medium uppercase leading-snug tracking-[0.06em] text-white/95 sm:mt-3 sm:text-xs sm:tracking-[0.2em]">
                <span className="block whitespace-nowrap sm:inline">Électronique · Robotique</span>
                <span className="hidden sm:inline"> · </span>
                <span className="block whitespace-nowrap sm:inline">Automatisme · Électricité</span>
              </p>
              <p className="hero-sub-2 mt-1 text-[10px] leading-snug text-white/75 sm:mt-1.5 sm:text-sm sm:text-white/65">
                Ingénierie, Prototypage &amp; Systèmes Intelligents
              </p>
            </div>
          </div>
          </div>

          {/* External pagination & controls BELOW the banner (never overlaps text) */}
          {currentScene && (
            <div className="flex items-center justify-between gap-3 px-1">
              <span className="truncate font-mono text-[11px] text-fg-subtle">
                {currentScene.label}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Scènes de la bannière">
                  {activeScenes.map((scene, idx) => {
                    const isActive = idx === safeSceneIndex;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Afficher la scène ${scene.label}`}
                        onClick={() => setSceneIndex(idx)}
                        className={`relative h-[4px] overflow-hidden rounded-full bg-fg/20 transition-all duration-300 ${
                          isActive ? 'w-8' : 'w-4 hover:bg-fg/40'
                        }`}
                      >
                        {isActive && (
                          <span
                            key={`${scene.id}-${safeSceneIndex}`}
                            className="hero-segment-fill absolute inset-0 rounded-full bg-brand-blue"
                            style={{
                              animationPlayState: heroHovered || !tabVisible ? 'paused' : 'running',
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroHovered((p) => !p)}
                  aria-label={heroHovered ? 'Reprendre le carrousel' : 'Mettre en pause le carrousel'}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong"
                >
                  {heroHovered ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSceneIndex((i) => (i + 1) % activeScenes.length)}
                  aria-label="Scène suivante"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg-strong"
                >
                  <SkipForward className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Live Animated Announcements Section (hidden automatically when empty) */}
      {announcements.length > 0 && (
        <RevealOnScroll>
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-tight text-fg-strong">
                Actualités &amp; Annonces
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="inline-flex items-center gap-1 font-mono text-xs font-medium text-brand-blue transition-opacity hover:opacity-80"
              >
                Voir tout
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <AnnouncementsHeroCarousel
              items={featuredAnnouncements}
              compact
              paused={Boolean(readingItem)}
              onRead={setReadingItem}
            />

            <AnnouncementsRecentGrid
              items={announcements}
              variant="row"
              onRead={setReadingItem}
            />

            <AnnouncementsMarquee
              items={announcements}
              variant="compact"
              onRead={setReadingItem}
            />
          </section>
        </RevealOnScroll>
      )}

      {/* Quick Access Cards */}
      <RevealOnScroll>
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACCESS_CARDS.map(({ id, title, subtitle, description, Icon }) => (
            <SpotlightCard
              key={id}
              as="button"
              type="button"
              onClick={() => onNavigate(id)}
              className="flex flex-col justify-between p-5 text-left"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="hub-chip">{subtitle}</span>
                  <Icon className="h-4 w-4 text-fg-subtle" />
                </div>
                <h2 className="mt-3.5 text-base font-bold tracking-tight text-fg-strong">
                  {title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-fg-muted sm:text-sm">
                  {description}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-brand-blue">
                Ouvrir
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </SpotlightCard>
          ))}
        </section>
      </RevealOnScroll>

      {/* Portal Full Reader Modal */}
      <AnnouncementReadModal item={readingItem} onClose={() => setReadingItem(null)} />

      {/* Animated Floating Tasks Bubble */}
      <TasksBubble onNavigate={onNavigate} />
    </div>
  );
};
