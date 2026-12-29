import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpenCheck,
  CalendarClock,
  Cpu,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Moon,
  Search,
  Sun,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { TabId } from '../types';
import { useHub } from '../context/HubContext';
import { useTheme } from '../context/ThemeContext';
import { OFFICIAL_SOCIALS } from '../config/socials';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: TabId) => void;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  action: () => void;
  external?: boolean;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, onNavigate }) => {
  const { data, user } = useHub();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (tab: TabId) => () => {
      onNavigate(tab);
      onClose();
    };

    const nav: PaletteItem[] = [
      { id: 'nav-dash', group: 'Navigation', title: 'Tableau de bord', subtitle: 'Vue synthétique du jour', icon: LayoutDashboard, action: go('dashboard') },
      { id: 'nav-acad', group: 'Navigation', title: 'Académique', subtitle: 'Emploi du temps & Évaluations', icon: CalendarClock, action: go('academic') },
      { id: 'nav-res', group: 'Navigation', title: 'Ressources', subtitle: 'PDF, projets, vidéos & schémas', icon: FolderOpen, action: go('resources') },
      { id: 'nav-ann', group: 'Navigation', title: 'Annonces', subtitle: 'Actualités en temps réel', icon: Megaphone, action: go('announcements') },
      { id: 'nav-sync', group: 'Navigation', title: 'Sync-Rencontre', subtitle: 'Dates communes inter-filières', icon: Users, action: go('sync') },
      { id: 'nav-nb', group: 'Navigation', title: 'Mon lien', subtitle: 'Espace lien personnel', icon: BookOpenCheck, action: go('notebook') },
      { id: 'nav-cge', group: 'Navigation', title: 'CGE – U-AUBEN', subtitle: 'Projets, Kanban & Réunions', icon: Cpu, action: go('cge') },
      { id: 'nav-focus', group: 'Navigation', title: 'Focus & Routine', subtitle: 'Minuteur Pomodoro, habitudes & journal', icon: Timer, action: go('focus') },
      {
        id: 'act-theme',
        group: 'Actions',
        title: theme === 'dark' ? 'Passer en mode clair éditorial' : 'Passer en mode sombre mat',
        subtitle: 'Changer le thème visuel',
        icon: theme === 'dark' ? Sun : Moon,
        action: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    const personalLinkItems: PaletteItem[] =
      user && data.personalLinks?.notebookLmUrl?.startsWith('https://')
        ? [
            {
              id: 'personal-link-main',
              group: 'Mon lien',
              title: 'Ouvrir mon lien personnel',
              subtitle: 'Accès rapide privé',
              icon: BookOpenCheck,
              external: true,
              action: () => {
                window.open(data.personalLinks!.notebookLmUrl!, '_blank', 'noopener,noreferrer');
                onClose();
              },
            },
          ]
        : [];

    const courses: PaletteItem[] = data.courses.map((c) => ({
      id: `crs-${c.id}`,
      group: 'Cours',
      title: c.subject,
      subtitle: `${c.day} · ${c.startTime}–${c.endTime} · ${c.room}`,
      icon: CalendarClock,
      action: go('academic'),
    }));

    const evals: PaletteItem[] = data.evaluations.map((ev) => ({
      id: `ev-${ev.id}`,
      group: 'Évaluations',
      title: ev.title,
      subtitle: `${ev.subject} · Coef. ${ev.coefficient}`,
      icon: GraduationCap,
      action: go('academic'),
    }));

    const tasks: PaletteItem[] = data.cgeTasks.map((t) => ({
      id: `tsk-${t.id}`,
      group: 'CGE U-AUBEN',
      title: t.title,
      subtitle: `${t.assignee} · ${t.priority}`,
      icon: Cpu,
      action: go('cge'),
    }));

    const socialItems: PaletteItem[] = OFFICIAL_SOCIALS.map((s) => ({
      id: `soc-${s.id}`,
      group: 'Réseaux',
      title: s.label,
      subtitle: s.handle,
      icon: s.Icon,
      external: true,
      action: () => {
        window.open(s.url, '_blank', 'noopener,noreferrer');
        onClose();
      },
    }));

    return [...nav, ...socialItems, ...personalLinkItems, ...evals, ...courses, ...tasks];
  }, [data, onNavigate, onClose, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/55 px-4 pt-[12vh] backdrop-blur-[6px] animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Recherche rapide"
        className="w-full max-w-[40rem] overflow-hidden rounded-2xl border border-line-strong bg-surface/95 backdrop-blur-xl animate-appear"
      >
        <div className="relative flex items-center border-b border-line">
          <Search className="pointer-events-none absolute left-5 h-5 w-5 text-fg-subtle" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un cours, une tâche CGE ou un raccourci…"
            className="h-14 w-full bg-transparent pl-13 pr-12 text-base text-fg placeholder:text-fg-subtle outline-none"
            style={{ paddingLeft: '3.25rem' }}
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3.5 rounded-full p-1.5 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
            aria-label="Fermer la recherche"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-fg-muted">
              Aucun résultat pour « {query} ».
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={item.action}
                      className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-fg/[0.06]"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-deep text-fg-strong">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-fg-strong">{item.title}</p>
                        <p className="truncate font-mono text-[11px] text-fg-subtle">
                          {item.group} · {item.subtitle}
                        </p>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-fg-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-fg-strong" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-[10px] text-fg-subtle">
          <span>Navigation instantanée David HUB OS</span>
          <span>ESC pour fermer</span>
        </div>
      </div>
    </div>
  );
};
