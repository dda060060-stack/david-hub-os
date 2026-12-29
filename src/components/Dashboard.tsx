import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Cpu,
  FolderOpen,
  Megaphone,
} from 'lucide-react';
import { Announcement, TabId } from '../types';
import { formatLongDate } from '../utils/date';
import { SpotlightCard } from './SpotlightCard';
import { RevealOnScroll } from './RevealOnScroll';
import { OFFICIAL_SOCIALS } from '../config/socials';
import { TasksBubble } from './TasksBubble';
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
    title: 'Planification de rencontres & événements',
    subtitle: 'Planification',
    description: 'Trouvez rapidement une date commune pour vos réunions, rencontres ou événements.',
    Icon: CalendarDays,
  },
  {
    id: 'cge',
    title: 'Projet Génie Électrique',
    subtitle: 'Projets',
    description: 'Projets en cours, tâches Kanban, réunions et comptes-rendus collaboratifs.',
    Icon: Cpu,
  },
];

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [now, setNow] = useState(() => Date.now());
  const { announcements } = useAnnouncements();
  const [readingItem, setReadingItem] = useState<Announcement | null>(null);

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
              Planification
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

        {/* Official Hub TechGenie Cover Visual */}
        <div className="hero-stagger-4 group relative aspect-[16/9] max-h-[300px] w-full overflow-hidden rounded-2xl border border-line bg-ink">
          <img
            src="/assets/hero/hero-cover.webp"
            alt="Hub TechGenie — Électronique, Robotique, Automatisme, Électricité"
            className="h-full w-full object-cover object-center transition-transform duration-700 ease-koda-out group-hover:scale-[1.02]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 via-black/25 to-transparent p-5">
            <span className="hub-chip-solid">Hub TechGenie</span>
            <span className="hidden font-mono text-[11px] text-white/75 sm:inline">
              Électronique · Robotique · Automatisme · Électricité
            </span>
          </div>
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
