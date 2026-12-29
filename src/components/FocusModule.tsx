import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sunrise,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HabitItem, JournalEntry } from '../types';
import { useHub } from '../context/HubContext';
import { useTimer } from '../context/TimerContext';
import { computeHabitStreak, formatFrenchDate, getTodayKey } from '../utils/date';
import { playChime } from '../utils/audio';

const MOOD_META: Record<JournalEntry['mood'], { label: string }> = {
  excellent: { label: 'Déterminé' },
  bon: { label: 'Confiant' },
  moyen: { label: 'Stable' },
  difficile: { label: 'Fatigué' },
};

export const FocusModule: React.FC = () => {
  const {
    data,
    updateFocusSettings,
    toggleHabitToday,
    addHabit,
    deleteHabit,
    setWakeUpLog,
    addJournalEntry,
    deleteJournalEntry,
  } = useHub();
  const timer = useTimer();

  const [zenMode, setZenMode] = useState(false);
  const [newHabitLabel, setNewHabitLabel] = useState('');
  const [newHabitCat, setNewHabitCat] = useState<HabitItem['category']>('etude');

  const [victory, setVictory] = useState('');
  const [improvement, setImprovement] = useState('');
  const [tomorrowGoal, setTomorrowGoal] = useState('');
  const [mood, setMood] = useState<JournalEntry['mood']>('bon');
  const [journalSaved, setJournalSaved] = useState(false);

  const todayKey = getTodayKey();
  const todayLog = data.habitLogs[todayKey] ?? { completedIds: [] };
  const streak = useMemo(
    () => computeHabitStreak(data.habits, data.habitLogs),
    [data.habits, data.habitLogs]
  );

  const todaySessions = useMemo(
    () => data.focusSessions.filter((s) => s.date === todayKey),
    [data.focusSessions, todayKey]
  );
  const todayFocusMinutes = todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0);

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitLabel.trim()) return;
    addHabit({ label: newHabitLabel.trim(), category: newHabitCat });
    setNewHabitLabel('');
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!victory.trim() || !tomorrowGoal.trim()) return;
    addJournalEntry({
      date: todayKey,
      victory: victory.trim(),
      improvement: improvement.trim() || 'Maintenir la régularité et la clarté.',
      tomorrowGoal: tomorrowGoal.trim(),
      mood,
    });
    setVictory('');
    setImprovement('');
    setTomorrowGoal('');
    setJournalSaved(true);
    window.setTimeout(() => setJournalSaved(false), 2500);
  };

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (timer.progress / 100) * circumference;

  const timerCard = (
    <div
      className={`${
        zenMode
          ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink p-6'
          : 'hub-card p-6'
      }`}
    >
      <div
        className={`flex w-full flex-wrap items-center justify-between gap-2 ${
          zenMode ? 'mb-6 max-w-xl' : ''
        }`}
      >
        <div className="inline-flex rounded-full border border-line bg-ink-raised p-1">
          <button
            type="button"
            onClick={() => timer.switchPhase('focus')}
            className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
              timer.phase === 'focus'
                ? 'bg-fg-strong text-ink'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Focus ({data.focusSettings.focusMinutes}m)
          </button>
          <button
            type="button"
            onClick={() => timer.switchPhase('break')}
            className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
              timer.phase === 'break'
                ? 'bg-fg-strong text-ink'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Pause ({data.focusSettings.breakMinutes}m)
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !data.focusSettings.soundEnabled;
              updateFocusSettings({ soundEnabled: next });
              if (next) playChime('break-done');
            }}
            className={`rounded-full border p-2 transition-colors ${
              data.focusSettings.soundEnabled
                ? 'border-fg-strong bg-fg-strong text-ink'
                : 'border-line bg-surface-deep text-fg-muted hover:border-line-strong hover:text-fg-strong'
            }`}
            title={data.focusSettings.soundEnabled ? 'Couper le son' : 'Activer le son discret'}
            aria-label="Basculer le son"
          >
            {data.focusSettings.soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setZenMode((prev) => !prev)}
            className="rounded-full border border-line bg-surface-deep p-2 text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
            title={zenMode ? 'Quitter le mode plein écran' : 'Mode anti-distraction plein écran'}
            aria-label="Mode anti-distraction"
          >
            {zenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {timer.justFinished && (
        <div className="mt-4 flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-line-strong bg-fg/[0.04] px-4 py-2.5 text-sm text-fg-strong">
          <span>
            {timer.justFinished === 'focus'
              ? 'Session Focus validée ! Place à une courte pause.'
              : 'Pause terminée. Prêt pour la prochaine session ?'}
          </span>
          <button
            type="button"
            onClick={timer.clearJustFinished}
            className="text-xs underline opacity-85 hover:opacity-100"
          >
            OK
          </button>
        </div>
      )}

      {/* Circular Countdown */}
      <div className="relative mx-auto my-7 flex h-60 w-60 items-center justify-center">
        <svg className="h-60 w-60 -rotate-90" viewBox="0 0 240 240">
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="rgb(var(--line-rgb) / 0.1)"
            strokeWidth="8"
          />
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="rgb(var(--fg-strong))"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-700 ease-koda-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-5xl font-bold tracking-tight text-fg-strong tabular-nums">
            {timer.formatted}
          </span>
          <span className="mt-2 font-mono text-[10px] uppercase tracking-widest text-fg-subtle">
            {timer.phase === 'focus' ? 'Anti-distraction' : 'Récupération'}
          </span>
        </div>
      </div>

      {/* Subject input */}
      <div className="mx-auto w-full max-w-sm">
        <input
          value={timer.subject}
          onChange={(e) => timer.setSubject(e.target.value)}
          placeholder="Objectif / matière de cette session…"
          className="hub-input rounded-full text-center"
        />
      </div>

      {/* Controls */}
      <div className="mx-auto mt-5 flex w-full max-w-sm items-center gap-3">
        <button type="button" onClick={timer.toggle} className="hub-btn-primary flex-1 py-3">
          {timer.isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {timer.isRunning ? 'Mettre en pause' : 'Démarrer'}
        </button>
        <button
          type="button"
          onClick={timer.reset}
          className="hub-btn-secondary px-4 py-3"
          title="Réinitialiser"
          aria-label="Réinitialiser le minuteur"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {!zenMode && (
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 sm:grid-cols-4">
          <div>
            <label className="hub-label">Focus (min)</label>
            <input
              type="number"
              min={5}
              max={120}
              value={data.focusSettings.focusMinutes}
              onChange={(e) =>
                updateFocusSettings({
                  focusMinutes: Math.max(5, Math.min(120, Number(e.target.value) || 25)),
                })
              }
              className="hub-input font-mono text-xs"
            />
          </div>
          <div>
            <label className="hub-label">Pause (min)</label>
            <input
              type="number"
              min={1}
              max={30}
              value={data.focusSettings.breakMinutes}
              onChange={(e) =>
                updateFocusSettings({
                  breakMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 5)),
                })
              }
              className="hub-input font-mono text-xs"
            />
          </div>
          <div className="hub-subcard p-2.5 text-center">
            <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
              Sessions jour
            </p>
            <p className="mt-1 font-mono text-lg font-bold text-fg-strong tabular-nums">
              {todaySessions.length}
            </p>
          </div>
          <div className="hub-subcard p-2.5 text-center">
            <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
              Temps total
            </p>
            <p className="mt-1 font-mono text-lg font-bold text-fg-strong tabular-nums">
              {todayFocusMinutes}m
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <header className="border-b border-line pb-6">
        <h1 className="font-display flex items-center gap-2.5 text-2xl font-extrabold text-fg-strong">
          <Timer className="h-6 w-6 shrink-0 text-fg-strong" />
          <span className="truncate">Focus, Routine &amp; Confiance</span>
        </h1>
        <p className="mt-1 text-sm text-fg-muted">
          Pomodoro configurable avec signal audio Web Audio API, discipline quotidienne et journal.
        </p>
      </header>

      {/* Top Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {timerCard}

        {/* Routine Réveil & Habitudes */}
        <section className="hub-card flex flex-col p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sunrise className="h-5 w-5 text-fg-strong" />
              <div>
                <h2 className="text-lg font-semibold text-fg-strong">Routine Réveil &amp; Discipline</h2>
                <p className="text-xs text-fg-muted">
                  Cochez au moins 60 % pour maintenir la série.
                </p>
              </div>
            </div>
            <span className="hub-chip-solid px-3 py-1 text-xs tabular-nums">
              {streak} jour{streak > 1 ? 's' : ''}
            </span>
          </div>

          <div className="hub-subcard mt-4 grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2">
            <div>
              <label className="hub-label">Réveil cible</label>
              <input
                type="time"
                value={data.focusSettings.targetWakeUp}
                onChange={(e) => updateFocusSettings({ targetWakeUp: e.target.value })}
                className="hub-input font-mono text-xs"
              />
            </div>
            <div>
              <label className="hub-label">Réveil réel aujourd’hui</label>
              <input
                type="time"
                value={todayLog.wakeUpTime ?? ''}
                onChange={(e) => setWakeUpLog(e.target.value, todayKey)}
                className="hub-input font-mono text-xs"
              />
            </div>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {data.habits.map((habit) => {
              const checked = todayLog.completedIds.includes(habit.id);
              return (
                <div
                  key={habit.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    checked
                      ? 'border-fg/15 bg-fg/[0.04]'
                      : 'border-line bg-surface-deep/60 hover:border-line-strong'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleHabitToday(habit.id, todayKey)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <CheckCircle2
                      className={`h-5 w-5 shrink-0 transition-colors ${
                        checked ? 'text-fg-strong' : 'text-fg-subtle'
                      }`}
                    />
                    <span
                      className={`truncate text-sm ${
                        checked ? 'text-fg-subtle line-through' : 'text-fg'
                      }`}
                    >
                      {habit.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteHabit(habit.id)}
                    className="shrink-0 rounded-full p-1 text-fg-subtle hover:bg-fg/[0.08] hover:text-fg-strong"
                    title="Supprimer cette habitude"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddHabit} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              value={newHabitLabel}
              onChange={(e) => setNewHabitLabel(e.target.value)}
              placeholder="Ajouter une habitude…"
              className="hub-input flex-1 text-xs"
            />
            <div className="flex gap-2">
              <select
                value={newHabitCat}
                onChange={(e) => setNewHabitCat(e.target.value as HabitItem['category'])}
                className="hub-select w-full text-xs sm:w-28"
              >
                <option value="corps">Corps</option>
                <option value="mental">Mental</option>
                <option value="etude">Étude</option>
                <option value="sommeil">Sommeil</option>
              </select>
              <button type="submit" className="hub-btn-primary shrink-0 px-3.5" title="Ajouter">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Journal Confiance en soi */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <form onSubmit={handleSaveJournal} className="hub-card space-y-4 p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-fg-strong">Journal Confiance en soi</h2>
          </div>

          <div>
            <label className="hub-label">État d’esprit</label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(Object.keys(MOOD_META) as JournalEntry['mood'][]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`rounded-full border py-2 text-center font-mono text-[11px] font-medium transition-colors ${
                    mood === m
                      ? 'border-fg-strong bg-fg-strong text-ink'
                      : 'border-line bg-surface-deep text-fg-muted hover:text-fg-strong'
                  }`}
                >
                  {MOOD_META[m].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="hub-label">1 victoire du jour *</label>
            <textarea
              required
              rows={2}
              value={victory}
              onChange={(e) => setVictory(e.target.value)}
              placeholder="De quoi es-tu fier aujourd’hui ?"
              className="hub-input resize-none"
            />
          </div>

          <div>
            <label className="hub-label">1 point à améliorer</label>
            <textarea
              rows={2}
              value={improvement}
              onChange={(e) => setImprovement(e.target.value)}
              placeholder="Un petit ajustement concret pour demain…"
              className="hub-input resize-none"
            />
          </div>

          <div>
            <label className="hub-label">Objectif n°1 de demain *</label>
            <input
              required
              value={tomorrowGoal}
              onChange={(e) => setTomorrowGoal(e.target.value)}
              placeholder="La tâche prioritaire non négociable"
              className="hub-input"
            />
          </div>

          <button type="submit" className="hub-btn-primary w-full">
            {journalSaved ? 'Entrée enregistrée ✓' : 'Enregistrer dans mon journal'}
          </button>
        </form>

        <section className="hub-card p-6 lg:col-span-3">
          <h2 className="mb-4 text-lg font-semibold text-fg-strong">
            Historique ({data.journalEntries.length})
          </h2>
          {data.journalEntries.length === 0 ? (
            <p className="text-sm text-fg-muted">Aucune entrée enregistrée pour le moment.</p>
          ) : (
            <div className="max-h-[500px] space-y-3 overflow-y-auto pr-1">
              {data.journalEntries.map((entry) => (
                <div key={entry.id} className="hub-subcard p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="hub-chip">{MOOD_META[entry.mood]?.label ?? 'Note'}</span>
                      <span className="font-mono text-xs font-medium text-fg-muted">
                        {formatFrenchDate(entry.date)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteJournalEntry(entry.id)}
                      className="rounded-full p-1 text-fg-subtle hover:bg-fg/[0.08] hover:text-fg-strong"
                      title="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 text-sm">
                    <p className="text-fg">
                      <span className="font-semibold text-fg-strong">Victoire :</span>{' '}
                      {entry.victory}
                    </p>
                    <p className="text-fg-muted">
                      <span className="font-semibold text-fg-strong">À améliorer :</span>{' '}
                      {entry.improvement}
                    </p>
                    <p className="text-fg-strong">
                      <span className="font-semibold text-fg-strong">Objectif n°1 :</span>{' '}
                      {entry.tomorrowGoal}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
