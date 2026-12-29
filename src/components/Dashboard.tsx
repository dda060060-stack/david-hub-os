import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { DAYS_OF_WEEK, TabId } from '../types';
import { useHub } from '../context/HubContext';
import { useTimer } from '../context/TimerContext';
import {
  computeHabitStreak,
  formatFrenchDate,
  formatLongDate,
  getCountdown,
  getFrenchDayName,
  getTodayKey,
  timeToMinutes,
} from '../utils/date';
import { SpotlightCard } from './SpotlightCard';
import { RevealOnScroll } from './RevealOnScroll';

interface DashboardProps {
  onNavigate: (tab: TabId) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { data, user } = useHub();
  const timer = useTimer();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = getTodayKey();
  const currentDate = new Date(now);
  const currentDay = getFrenchDayName(currentDate);
  const currentMinutes = currentDate.getHours() * 60 + currentDate.getMinutes();

  const nextCourse = useMemo(() => {
    if (data.courses.length === 0) return null;
    if (currentDay) {
      const todayCourses = data.courses
        .filter((c) => c.day === currentDay)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
      const ongoingOrUpcoming = todayCourses.find((c) => timeToMinutes(c.endTime) > currentMinutes);
      if (ongoingOrUpcoming) {
        return {
          course: ongoingOrUpcoming,
          isToday: true,
          isOngoing: timeToMinutes(ongoingOrUpcoming.startTime) <= currentMinutes,
        };
      }
    }
    const startIdx = currentDay ? DAYS_OF_WEEK.indexOf(currentDay) : -1;
    for (let offset = 1; offset <= 7; offset += 1) {
      const day = DAYS_OF_WEEK[(startIdx + offset) % DAYS_OF_WEEK.length];
      const dayCourses = data.courses
        .filter((c) => c.day === day)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
      if (dayCourses.length > 0) {
        return { course: dayCourses[0], isToday: false, isOngoing: false };
      }
    }
    return null;
  }, [data.courses, currentDay, currentMinutes]);

  const nextEvaluation = useMemo(() => {
    return (
      data.evaluations
        .filter((e) => e.status !== 'rendu' && new Date(e.dueDate).getTime() > now)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0] ?? null
    );
  }, [data.evaluations, now]);

  const evalCountdown = nextEvaluation ? getCountdown(nextEvaluation.dueDate, now) : null;

  const priorityCgeTasks = useMemo(() => {
    const rank = { haute: 0, moyenne: 1, basse: 2 };
    return data.cgeTasks
      .filter((t) => t.status !== 'terminee')
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .slice(0, 4);
  }, [data.cgeTasks]);

  const habitTodayCompleted = (data.habitLogs[todayKey]?.completedIds ?? []).filter((id) =>
    data.habits.some((h) => h.id === id)
  ).length;
  const habitRatio = data.habits.length > 0 ? habitTodayCompleted / data.habits.length : 0;
  const focusToday = data.focusSessions.filter((s) => s.date === todayKey);
  const focusRatio = Math.min(1, focusToday.length / 2);
  const journalToday = data.journalEntries.some((j) => j.date === todayKey);
  const regularityScore = Math.round(habitRatio * 60 + focusRatio * 25 + (journalToday ? 15 : 0));
  const streak = useMemo(
    () => computeHabitStreak(data.habits, data.habitLogs),
    [data.habits, data.habitLogs]
  );

  const avgNotebookProgress = useMemo(() => {
    if (data.notebooks.length === 0) return 0;
    const sum = data.notebooks.reduce((acc, n) => {
      const pct = n.chaptersTotal > 0 ? (n.chaptersMastered / n.chaptersTotal) * 100 : 0;
      return acc + Math.min(100, pct);
    }, 0);
    return Math.round(sum / data.notebooks.length);
  }, [data.notebooks]);

  return (
    <div className="space-y-12 animate-appear">
      {/* Hero Section (Koda restrained composition + official 16:9 cover) */}
      <section className="space-y-6 border-b border-line pb-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-w-2xl">
            <p className="hero-stagger-1 font-mono text-xs uppercase tracking-widest text-fg-subtle">
              {formatLongDate(currentDate)}
            </p>
            <h1 className="hero-stagger-2 font-display mt-3 text-[clamp(2rem,1.2rem+3vw,3.75rem)] font-extrabold leading-[0.95] tracking-[-0.03em] text-fg-strong">
              Apprendre. Structurer. Avancer.
            </h1>
            <p className="hero-stagger-3 mt-4 max-w-[56ch] text-base leading-relaxed text-fg-muted sm:text-lg">
              Poste de pilotage personnel Hub TechGenie — emploi du temps, carnets NotebookLM,
              projets CGE U-AUBEN et concentration.
            </p>
          </div>
          <div className="hero-stagger-3 flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('focus')}
              className="hub-btn-brand"
            >
              <Play className="h-4 w-4" />
              Session Focus
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notebook')}
              className="hub-btn-secondary"
            >
              NotebookLM
            </button>
          </div>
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

      {/* KPI Bento Row (exact monochrome Koda surfaces, zero pastel pills) */}
      <RevealOnScroll>
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <SpotlightCard
            as="button"
            type="button"
            onClick={() => onNavigate('academic')}
            className="p-6 text-left"
          >
            <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
              Prochain cours
            </p>
            {nextCourse ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {nextCourse.isOngoing && <span className="hub-chip-solid">En cours</span>}
                  <span className="font-mono text-[11px] text-fg-muted">
                    {nextCourse.isToday ? "Aujourd'hui" : nextCourse.course.day} ·{' '}
                    {nextCourse.course.startTime}–{nextCourse.course.endTime}
                  </span>
                </div>
                <h2 className="mt-2 truncate text-base font-semibold tracking-tight text-fg-strong">
                  {nextCourse.course.subject}
                </h2>
                <p className="mt-1 truncate text-xs text-fg-muted">
                  {nextCourse.course.room}
                  {nextCourse.course.teacher && ` · ${nextCourse.course.teacher}`}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-fg-subtle">Aucun cours planifié.</p>
            )}
          </SpotlightCard>

          <SpotlightCard
            as="button"
            type="button"
            onClick={() => onNavigate('academic')}
            className="p-6 text-left"
          >
            <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
              Prochaine évaluation
            </p>
            {nextEvaluation && evalCountdown ? (
              <div className="mt-4">
                <p className="font-display text-3xl font-extrabold tracking-tight text-fg-strong tabular-nums">
                  {evalCountdown.label}
                </p>
                <h2 className="mt-1.5 truncate text-sm font-semibold text-fg">
                  {nextEvaluation.title}
                </h2>
                <p className="mt-1 truncate font-mono text-[11px] text-fg-muted">
                  {nextEvaluation.subject} · Coef. {nextEvaluation.coefficient}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-fg-muted">Aucune échéance.</p>
            )}
          </SpotlightCard>

          <SpotlightCard
            as="button"
            type="button"
            onClick={() => onNavigate('focus')}
            className="p-6 text-left"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Régularité
              </p>
              <span className="hub-chip">{streak}j</span>
            </div>
            <div className="mt-4">
              <p className="font-display text-3xl font-extrabold tracking-tight text-fg-strong tabular-nums">
                {regularityScore}%
              </p>
              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-fg/10">
                <div
                  className="h-full rounded-full bg-fg-strong transition-all duration-500 ease-koda-out"
                  style={{ width: `${regularityScore}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[11px] text-fg-muted">
                {habitTodayCompleted}/{data.habits.length} habitudes · {focusToday.length} focus
              </p>
            </div>
          </SpotlightCard>

          <SpotlightCard
            as="button"
            type="button"
            onClick={() => onNavigate('notebook')}
            className="p-6 text-left"
          >
            <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
              NotebookLM
            </p>
            <div className="mt-4">
              <p className="font-display text-3xl font-extrabold tracking-tight text-fg-strong tabular-nums">
                {avgNotebookProgress}%
              </p>
              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-fg/10">
                <div
                  className="h-full rounded-full bg-fg-strong transition-all duration-500 ease-koda-out"
                  style={{ width: `${avgNotebookProgress}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[11px] text-fg-muted">
                {data.notebooks.length} carnets ·{' '}
                {data.notebooks.filter((n) => n.status === 'maitrise').length} maîtrisé(s)
              </p>
            </div>
          </SpotlightCard>
        </section>
      </RevealOnScroll>

      {/* Main Asymmetric Split (exact Koda 7 / 5 layout) */}
      <RevealOnScroll>
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Tâches prioritaires CGE */}
          <SpotlightCard as="div" className="p-6 lg:col-span-7">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
                  Tâches prioritaires CGE – U-AUBEN
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">
                  {data.cgeProjects.filter((p) => p.status === 'actif').length} projets actifs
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
                              task.priority === 'haute' ? 'hub-chip-solid' : 'hub-chip'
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

          {/* Right: Compact Focus Timer */}
          <SpotlightCard as="div" className="flex flex-col justify-between p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between border-b border-line pb-4">
                <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
                  Minuteur Focus
                </h2>
                <span className={timer.phase === 'focus' ? 'hub-chip-solid' : 'hub-chip'}>
                  {timer.phase === 'focus' ? 'Focus' : 'Pause'}
                </span>
              </div>

              <div className="my-10 text-center">
                <div className="font-display text-6xl font-extrabold tracking-[-0.04em] text-fg-strong tabular-nums">
                  {timer.formatted}
                </div>
                <p className="mt-2 truncate font-mono text-xs text-fg-muted">
                  {timer.subject || 'Session libre'}
                </p>
                <div className="mx-auto mt-5 h-1 w-full max-w-[240px] overflow-hidden rounded-full bg-fg/10">
                  <div
                    className="h-full rounded-full bg-fg-strong transition-all duration-500 ease-koda-out"
                    style={{ width: `${timer.progress}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button type="button" onClick={timer.toggle} className="hub-btn-primary flex-1">
                {timer.isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {timer.isRunning ? 'Pause' : 'Démarrer'}
              </button>
              <button
                type="button"
                onClick={timer.reset}
                className="hub-btn-secondary px-3"
                title="Réinitialiser"
                aria-label="Réinitialiser le minuteur"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </SpotlightCard>
        </section>
      </RevealOnScroll>

      {/* Bottom Asymmetric Row: NotebookLM + Cap & Confiance en soi */}
      <RevealOnScroll delayMs={60}>
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SpotlightCard as="div" className="p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
                Carnets NotebookLM
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notebook')}
                className="link-arrow inline-flex items-center gap-1 border-b border-line-strong pb-0.5 text-xs font-medium text-fg transition-colors hover:border-fg-strong"
              >
                Tout voir
                <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {data.notebooks.slice(0, 4).map((nb) => {
                const pct =
                  nb.chaptersTotal > 0 ? Math.round((nb.chaptersMastered / nb.chaptersTotal) * 100) : 0;
                const canOpen = Boolean(user && nb.url && nb.url.startsWith('https://'));
                const cardInner = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 text-sm font-semibold text-fg-strong group-hover:underline">
                        {nb.title}
                      </h3>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-fg-subtle group-hover:text-fg-strong" />
                    </div>
                    <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-fg-muted">
                      <span>
                        {nb.chaptersMastered}/{nb.chaptersTotal} chap.
                      </span>
                      <span className="font-semibold text-fg-strong tabular-nums">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-fg/10">
                      <div
                        className="h-full rounded-full bg-fg-strong"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </>
                );
                return canOpen ? (
                  <a
                    key={nb.id}
                    href={nb.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hub-subcard group p-4 transition-colors hover:border-line-strong"
                  >
                    {cardInner}
                  </a>
                ) : (
                  <button
                    key={nb.id}
                    type="button"
                    onClick={() => onNavigate('notebook')}
                    className="hub-subcard group p-4 text-left transition-colors hover:border-line-strong"
                  >
                    {cardInner}
                  </button>
                );
              })}
            </div>
          </SpotlightCard>

          <SpotlightCard as="div" className="p-6 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
                Cap &amp; Confiance en soi
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="link-arrow inline-flex items-center gap-1 border-b border-line-strong pb-0.5 text-xs font-medium text-fg transition-colors hover:border-fg-strong"
              >
                Journaliser
                <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
              </button>
            </div>
            {data.journalEntries[0] ? (
              <div className="hub-subcard space-y-4 p-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    Dernière victoire · {formatFrenchDate(data.journalEntries[0].date)}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg">
                    {data.journalEntries[0].victory}
                  </p>
                </div>
                <div className="border-t border-line pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    Objectif n°1 suivant
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-fg-strong">
                    {data.journalEntries[0].tomorrowGoal}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-fg-muted">
                Écrivez votre première entrée dans le journal.
              </p>
            )}
          </SpotlightCard>
        </section>
      </RevealOnScroll>
    </div>
  );
};
