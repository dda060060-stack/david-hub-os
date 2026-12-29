import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Cpu,
  FolderOpen,
  Megaphone,
  Users,
} from 'lucide-react';
import { TabId } from '../types';
import { useHub } from '../context/HubContext';
import { formatFrenchDate, formatLongDate } from '../utils/date';
import { SpotlightCard } from './SpotlightCard';
import { RevealOnScroll } from './RevealOnScroll';
import { OFFICIAL_SOCIALS } from '../config/socials';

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
    title: 'Date de rencontre',
    subtitle: 'Planification',
    description: 'Trouvez rapidement un créneau commun entre filières, clubs et universités.',
    Icon: Users,
  },
  {
    id: 'cge',
    title: 'CGE – U-AUBEN',
    subtitle: 'Club',
    description: 'Projets en cours, tâches Kanban, réunions et comptes-rendus du club.',
    Icon: Cpu,
  },
];

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { data } = useHub();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const currentDate = new Date(now);

  const priorityCgeTasks = useMemo(() => {
    const rank = { haute: 0, moyenne: 1, basse: 2 };
    return data.cgeTasks
      .filter((t) => t.status !== 'terminee')
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .slice(0, 5);
  }, [data.cgeTasks]);

  const activeProjectsCount = data.cgeProjects.filter((p) => p.status === 'actif').length;

  return (
    <div className="space-y-10 animate-appear">
      {/* Hero Section */}
      <section className="space-y-6 border-b border-line pb-10">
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
              et espace CGE U-AUBEN.
            </p>
          </div>
          <div className="hero-stagger-3 flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('sync')}
              className="hub-btn-blue"
            >
              <Users className="h-4 w-4" />
              Date de rencontre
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

        {/* Official Social Links (real monochrome SVG marks) */}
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

        {/* Official Hub TechGenie 16:9 Cover Visual */}
        <div className="hero-stagger-4 group relative aspect-[16/9] max-h-[360px] w-full overflow-hidden rounded-2xl border border-line bg-ink">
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

      {/* Quick Access Cards */}
      <RevealOnScroll>
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACCESS_CARDS.map(({ id, title, subtitle, description, Icon }) => (
            <SpotlightCard
              key={id}
              as="button"
              type="button"
              onClick={() => onNavigate(id)}
              className="flex flex-col justify-between p-6 text-left"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="hub-chip">{subtitle}</span>
                  <Icon className="h-4 w-4 text-fg-subtle" />
                </div>
                <h2 className="mt-4 text-lg font-bold tracking-tight text-fg-strong">{title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{description}</p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1 font-mono text-[11px] text-brand-blue">
                Ouvrir
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </SpotlightCard>
          ))}
        </section>
      </RevealOnScroll>

      {/* CGE Priority Tasks Summary */}
      <RevealOnScroll delayMs={60}>
        <section>
          <SpotlightCard as="div" className="p-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
                  Tâches prioritaires CGE – U-AUBEN
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">
                  {activeProjectsCount} projet{activeProjectsCount > 1 ? 's' : ''} actif
                  {activeProjectsCount > 1 ? 's' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cge')}
                className="link-arrow inline-flex items-center gap-1 border-b border-line-strong pb-0.5 text-xs font-medium text-fg transition-colors hover:border-fg-strong"
              >
                Ouvrir le Kanban
                <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
              </button>
            </div>

            {priorityCgeTasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-fg-muted">
                Toutes les tâches CGE sont terminées.
              </p>
            ) : (
              <div className="space-y-2">
                {priorityCgeTasks.map((task) => {
                  const project = data.cgeProjects.find((p) => p.id === task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="hub-subcard flex flex-col gap-2.5 p-4 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              task.priority === 'haute' ? 'hub-chip-orange' : 'hub-chip'
                            }
                          >
                            {task.priority}
                          </span>
                          <span className="truncate text-sm font-medium text-fg-strong">
                            {task.title}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-fg-muted">
                          {project ? project.title : 'CGE Général'} · {task.assignee} ·{' '}
                          {formatFrenchDate(task.deadline)}
                        </p>
                      </div>
                      <span className="hub-chip shrink-0 self-start sm:self-center">
                        {task.status === 'en_cours' ? 'En cours' : 'À faire'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </SpotlightCard>
        </section>
      </RevealOnScroll>
    </div>
  );
};
