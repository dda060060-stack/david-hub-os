import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PlannerBlock, PlannerCategory, PlannerGoal } from '../../types';
import {
  ReminderPreset,
  buildPlannerBlockGoogleUrl,
  downloadPlannerBlockIcs,
  downloadWeeklyPlannerIcs,
} from '../../utils/ics';
import {
  PLANNER_CATEGORIES,
  PersonalPlanningState,
  addDaysIso,
  exportPersonalPlanningJson,
  formatDurationMinutes,
  formatMinutes,
  formatMinutesCompact,
  formatWeekRangeLabel,
  getCategoryMeta,
  getLocalMondayIso,
  loadPersonalPlanning,
  makePlannerId,
  parseImportedPlanningJson,
  parseLocalIsoDate,
  savePersonalPlanning,
  toLocalIsoDate,
} from './personalPlannerStorage';

const HALF_ROW_PX = 18; // compact 30-min row (1h = 36px)
const DAY_LABELS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
const DAY_LABELS_LOWER = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;

const TIME_OPTIONS_MIN: number[] = Array.from({ length: (23 - 6) * 2 }, (_, i) => 360 + i * 30);

interface PersonalPlannerProps {
  addTrigger?: number;
  hideTopAddButton?: boolean;
}

export const PersonalPlanner: React.FC<PersonalPlannerProps> = ({
  addTrigger = 0,
  hideTopAddButton = false,
}) => {
  const [state, setState] = useState<PersonalPlanningState>(() => loadPersonalPlanning());
  const [weekStart, setWeekStart] = useState<string>(() => getLocalMondayIso());
  const [mobileDayIdx, setMobileDayIdx] = useState<number>(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  });
  const [showEarly, setShowEarly] = useState(false);
  const [showEvening, setShowEvening] = useState(false);
  const [reminderPreset, setReminderPreset] = useState<ReminderPreset>('30_10');
  const [toast, setToast] = useState<string | null>(null);

  // Weekly goals input
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState<PlannerCategory>('project');

  // Add / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<PlannerBlock | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<PlannerCategory>('project');
  const [formDate, setFormDate] = useState(() => toLocalIsoDate(new Date()));
  const [formStartMin, setFormStartMin] = useState(480); // 08:00
  const [formEndMin, setFormEndMin] = useState(540); // 09:00
  const [formLocation, setFormLocation] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDone, setFormDone] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    savePersonalPlanning(state);
  }, [state]);

  useEffect(() => {
    if (addTrigger > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addTrigger]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)),
    [weekStart]
  );

  const todayIso = toLocalIsoDate(new Date());

  const weekBlocks = useMemo(() => {
    const set = new Set(weekDates);
    return state.blocks
      .filter((b) => set.has(b.date))
      .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin);
  }, [state.blocks, weekDates]);

  const weekGoals = useMemo(
    () => state.goals.filter((g) => g.weekStart === weekStart),
    [state.goals, weekStart]
  );

  const startMinBound = showEarly ? 360 : 420; // 06:00 or 07:00
  const endMinBound = showEvening ? 1380 : 1140; // 23:00 (allows 22:30) or 19:00
  const visibleHalfMins = useMemo(() => {
    const arr: number[] = [];
    for (let m = startMinBound; m < endMinBound; m += 30) arr.push(m);
    return arr;
  }, [startMinBound, endMinBound]);

  const gridHeight = visibleHalfMins.length * HALF_ROW_PX;

  // Weekly stats
  const stats = useMemo(() => {
    let totalMin = 0;
    let doneCount = 0;
    const byCat: Record<PlannerCategory, number> = {
      project: 0,
      class: 0,
      study: 0,
      event: 0,
      break: 0,
    };
    for (const b of weekBlocks) {
      const dur = Math.max(0, b.endMin - b.startMin);
      totalMin += dur;
      byCat[b.category] = (byCat[b.category] ?? 0) + dur;
      if (b.done) doneCount++;
    }
    const pct = weekBlocks.length > 0 ? Math.round((doneCount / weekBlocks.length) * 100) : 0;
    return { totalMin, doneCount, totalBlocks: weekBlocks.length, pct, byCat };
  }, [weekBlocks]);

  const openAddModal = (dateIso?: string, startMin = 480) => {
    setEditingBlock(null);
    setFormTitle('');
    setFormCategory('project');
    setFormDate(dateIso ?? weekDates[mobileDayIdx] ?? todayIso);
    setFormStartMin(startMin);
    setFormEndMin(Math.min(1380, startMin + 60));
    setFormLocation('');
    setFormNotes('');
    setFormDone(false);
    setRepeatDays([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (block: PlannerBlock) => {
    setEditingBlock(block);
    setFormTitle(block.title);
    setFormCategory(block.category);
    setFormDate(block.date);
    setFormStartMin(block.startMin);
    setFormEndMin(block.endMin);
    setFormLocation(block.location ?? '');
    setFormNotes(block.notes ?? '');
    setFormDone(block.done);
    setRepeatDays([]);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Indiquez un titre.');
      return;
    }
    if (formEndMin <= formStartMin) {
      setFormError('L’heure de fin doit être après l’heure de début.');
      return;
    }

    if (editingBlock) {
      setState((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === editingBlock.id
            ? {
                ...b,
                title: formTitle.trim(),
                category: formCategory,
                date: formDate,
                startMin: formStartMin,
                endMin: formEndMin,
                location: formLocation.trim() || undefined,
                notes: formNotes.trim() || undefined,
                done: formDone,
              }
            : b
        ),
      }));
      notify('Bloc mis à jour.');
    } else {
      const targetDates = new Set<string>([formDate]);
      const baseMonday = getLocalMondayIso(parseLocalIsoDate(formDate));
      for (const dayIdx of repeatDays) {
        targetDates.add(addDaysIso(baseMonday, dayIdx));
      }
      const newBlocks: PlannerBlock[] = Array.from(targetDates).map((d) => ({
        id: makePlannerId('blk'),
        title: formTitle.trim(),
        category: formCategory,
        date: d,
        startMin: formStartMin,
        endMin: formEndMin,
        location: formLocation.trim() || undefined,
        notes: formNotes.trim() || undefined,
        done: false,
        createdAt: new Date().toISOString(),
      }));
      setState((prev) => ({
        ...prev,
        blocks: [...prev.blocks, ...newBlocks],
      }));
      notify(
        newBlocks.length > 1
          ? `${newBlocks.length} blocs ajoutés sur la semaine.`
          : 'Bloc ajouté.'
      );
    }
    setModalOpen(false);
  };

  const handleDeleteBlock = (id: string) => {
    setState((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== id),
    }));
    setModalOpen(false);
    notify('Bloc supprimé.');
  };

  const handleDuplicateBlock = (block: PlannerBlock) => {
    const copy: PlannerBlock = {
      ...block,
      id: makePlannerId('blk'),
      createdAt: new Date().toISOString(),
      sourceMeetingCode: undefined,
    };
    setState((prev) => ({ ...prev, blocks: [...prev.blocks, copy] }));
    setModalOpen(false);
    notify('Bloc dupliqué.');
  };

  const handleToggleBlockDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b)),
    }));
  };

  const handleDuplicatePreviousWeek = () => {
    const prevMonday = addDaysIso(weekStart, -7);
    const prevDates = new Set(Array.from({ length: 7 }, (_, i) => addDaysIso(prevMonday, i)));
    const prevBlocks = state.blocks.filter((b) => prevDates.has(b.date));
    if (prevBlocks.length === 0) {
      notify('Aucun bloc la semaine précédente.');
      return;
    }
    if (
      weekBlocks.length > 0 &&
      !window.confirm(
        `Copier les ${prevBlocks.length} bloc(s) de la semaine précédente en plus des blocs actuels ?`
      )
    ) {
      return;
    }
    const copies: PlannerBlock[] = prevBlocks.map((b) => ({
      ...b,
      id: makePlannerId('blk'),
      date: addDaysIso(b.date, 7),
      done: false,
      createdAt: new Date().toISOString(),
      sourceMeetingCode: undefined,
    }));
    setState((prev) => ({ ...prev, blocks: [...prev.blocks, ...copies] }));
    notify(`${copies.length} bloc(s) copié(s) depuis la semaine précédente.`);
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const goal: PlannerGoal = {
      id: makePlannerId('gol'),
      weekStart,
      title: goalTitle.trim(),
      category: goalCategory,
      done: false,
    };
    setState((prev) => ({ ...prev, goals: [...prev.goals, goal] }));
    setGoalTitle('');
  };

  const handleToggleGoal = (id: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, done: !g.done } : g)),
    }));
  };

  const handleDeleteGoal = (id: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = parseImportedPlanningJson(text);
    if (!res.ok || !res.state) {
      notify(res.error ?? 'Import impossible.');
      return;
    }
    setState(res.state);
    notify('Planning personnel importé.');
  };

  const goalsDoneCount = weekGoals.filter((g) => g.done).length;
  const mobileDate = weekDates[mobileDayIdx] ?? todayIso;
  const mobileDayBlocks = weekBlocks.filter((b) => b.date === mobileDate);

  return (
    <div className="space-y-4">
      {/* Top Week Navigation + Actions */}
      <div className="hub-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-line bg-surface-deep p-0.5">
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
              aria-label="Semaine précédente"
              className="rounded-full p-1.5 text-fg-muted transition-colors hover:text-fg-strong"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getLocalMondayIso())}
              className="px-2.5 py-1 text-xs font-medium text-fg-strong"
            >
              Aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
              aria-label="Semaine suivante"
              className="rounded-full p-1.5 text-fg-muted transition-colors hover:text-fg-strong"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="font-display text-sm font-bold text-fg-strong sm:text-base">
            {formatWeekRangeLabel(weekStart)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleDuplicatePreviousWeek}
            className="rounded-full border border-line bg-surface-deep px-3 py-1.5 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
            title="Copier les blocs de la semaine précédente"
          >
            Dupliquer la sem. préc.
          </button>

          <button
            type="button"
            onClick={() => exportPersonalPlanningJson(state)}
            className="rounded-full border border-line bg-surface-deep p-2 text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
            title="Exporter mon planning (JSON)"
            aria-label="Exporter mon planning (JSON)"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="rounded-full border border-line bg-surface-deep p-2 text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong"
            title="Importer un planning (JSON)"
            aria-label="Importer un planning (JSON)"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          {!hideTopAddButton && (
            <button
              type="button"
              onClick={() => openAddModal()}
              className="hub-btn-blue px-3.5 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter un bloc
            </button>
          )}
        </div>
      </div>

      {/* Compact Weekly Summary Strip */}
      <div className="hub-card space-y-2.5 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="rounded-full bg-fg-strong px-2.5 py-0.5 font-semibold text-ink tabular-nums">
              {formatDurationMinutes(stats.totalMin)}
            </span>
            {PLANNER_CATEGORIES.filter((c) => c.id !== 'break' && stats.byCat[c.id] > 0).map(
              (c) => (
                <span key={c.id} className="hub-chip tabular-nums">
                  {c.label} : {formatDurationMinutes(stats.byCat[c.id])}
                </span>
              )
            )}
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <select
              value={reminderPreset}
              onChange={(e) => setReminderPreset(e.target.value as ReminderPreset)}
              aria-label="Rappel par défaut"
              className="w-full rounded-full border border-line bg-surface-deep px-3 py-1.5 font-mono text-[11px] text-fg-muted outline-none sm:w-auto sm:px-2.5 sm:py-1 sm:text-[10px]"
            >
              <option value="30_10">Rappel 30 min + 10 min</option>
              <option value="30">Rappel 30 min</option>
              <option value="10">Rappel 10 min</option>
              <option value="60">Rappel 1 h</option>
              <option value="none">Sans rappel</option>
            </select>
            <button
              type="button"
              disabled={weekBlocks.length === 0}
              onClick={() => downloadWeeklyPlannerIcs(weekBlocks, weekStart, reminderPreset)}
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-deep px-3 py-1.5 text-[11px] font-medium text-fg-strong transition-colors hover:border-line-strong disabled:opacity-45 sm:w-auto sm:py-1"
            >
              <CalendarPlus className="h-3 w-3 shrink-0" />
              Exporter la semaine (.ics)
            </button>
          </div>
        </div>

        {/* Completion bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] text-fg-subtle tabular-nums">
            <span>
              Blocs faits : {stats.doneCount} / {stats.totalBlocks}
            </span>
            <span>{stats.pct} %</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-fg/10">
            <div
              className="h-full rounded-full bg-brand-blue transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Content: Weekly Grid (or Mobile Day View) + Weekly Priorities */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="hub-card space-y-2.5 p-3 sm:p-4">
          {/* Range toggles + Category legend */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
              {PLANNER_CATEGORIES.map((c) => (
                <span
                  key={c.id}
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium ${c.chipClass}`}
                >
                  {c.label}
                </span>
              ))}
            </div>
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => setShowEarly((v) => !v)}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] transition-colors ${
                  showEarly
                    ? 'border-fg-strong bg-fg-strong text-ink'
                    : 'border-line text-fg-subtle hover:text-fg-strong'
                }`}
              >
                {showEarly ? '− Tôt' : '+ Tôt (06h–07h)'}
              </button>
              <button
                type="button"
                onClick={() => setShowEvening((v) => !v)}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] transition-colors ${
                  showEvening
                    ? 'border-fg-strong bg-fg-strong text-ink'
                    : 'border-line text-fg-subtle hover:text-fg-strong'
                }`}
              >
                {showEvening ? '− Soirée' : '+ Soirée (19h–22h30)'}
              </button>
            </div>
          </div>

          {/* Empty state notice when no blocks in this week */}
          {weekBlocks.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line-strong bg-surface-deep/50 px-4 py-3">
              <p className="text-xs text-fg-muted">
                Votre planning de la semaine est vide — appuyez sur{' '}
                <span className="hidden sm:inline">une case ou sur </span>
                <strong className="font-semibold text-fg-strong">+ Ajouter un bloc</strong> pour
                planifier vos cours, révisions ou projets.
              </p>
              <button
                type="button"
                onClick={() => openAddModal()}
                className="hub-btn-blue px-3 py-1.5 text-xs"
              >
                + Ajouter un bloc
              </button>
            </div>
          )}

          {/* Mobile Day-by-Day View (< sm) */}
          <div className="space-y-2.5 sm:hidden" style={{ touchAction: 'pan-x pan-y' }}>
            <div className="grid grid-cols-7 gap-1">
              {weekDates.map((iso, idx) => {
                const count = weekBlocks.filter((b) => b.date === iso).length;
                const d = parseLocalIsoDate(iso);
                const active = idx === mobileDayIdx;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setMobileDayIdx(idx)}
                    className={`flex flex-col items-center rounded-xl border py-1.5 transition-colors ${
                      active
                        ? 'border-brand-blue bg-brand-blue text-white'
                        : iso === todayIso
                          ? 'border-fg-strong/40 bg-surface-deep text-fg-strong'
                          : 'border-line bg-surface-deep text-fg-muted'
                    }`}
                  >
                    <span className="text-[10px] font-medium leading-none">
                      {DAY_LABELS_SHORT[idx]}
                    </span>
                    <span className="mt-1 text-xs font-semibold leading-none tabular-nums">
                      {d.getDate()}
                    </span>
                    <span
                      className={`mt-1 font-mono text-[9px] leading-none ${
                        count > 0 ? (active ? 'text-white/90' : 'text-brand-blue') : 'opacity-0'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              {mobileDayBlocks.length === 0 ? (
                <p className="rounded-xl border border-line bg-surface-deep/40 py-6 text-center text-xs text-fg-muted">
                  Rien de prévu ce jour.
                </p>
              ) : (
                mobileDayBlocks.map((b) => {
                  const meta = getCategoryMeta(b.category);
                  return (
                    <div
                      key={b.id}
                      className={`flex items-start gap-2.5 rounded-xl p-3 ${meta.blockClass} ${
                        b.done ? 'opacity-60' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleBlockDone(b.id)}
                        aria-label={b.done ? 'Marquer non fait' : 'Marquer fait'}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          b.done
                            ? 'border-current bg-current/20'
                            : 'border-current/45 bg-transparent'
                        }`}
                      >
                        {b.done && <Check className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(b)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="font-mono text-[10px] opacity-85 tabular-nums">
                          {formatMinutesCompact(b.startMin)}–{formatMinutesCompact(b.endMin)}
                        </p>
                        <p
                          className={`truncate text-sm font-semibold ${
                            b.done ? 'line-through' : ''
                          }`}
                        >
                          {b.title}
                        </p>
                        {b.location && (
                          <p className="truncate text-[11px] opacity-80">{b.location}</p>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
              <button
                type="button"
                onClick={() => openAddModal(mobileDate, 480)}
                className="hub-btn-secondary w-full justify-center py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter sur ce jour
              </button>
            </div>
          </div>

          {/* Desktop 7-Day Compact Weekly Grid (>= sm) */}
          <div className="hidden overflow-x-auto rounded-xl border border-black/[0.08] bg-white select-none dark:border-white/[0.07] dark:bg-[#101012] sm:block">
            <div className="min-w-[540px]">
              {/* Header */}
              <div
                className="grid border-b border-black/[0.08] dark:border-white/[0.07]"
                style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
              >
                <div />
                {weekDates.map((iso, idx) => {
                  const d = parseLocalIsoDate(iso);
                  const isToday = iso === todayIso;
                  return (
                    <div
                      key={iso}
                      className={`flex flex-col items-center justify-center border-l border-black/[0.07] py-1.5 dark:border-white/[0.06] ${
                        isToday ? 'bg-brand-blue/10' : ''
                      }`}
                    >
                      <span className="text-[11px] leading-none text-[#52525B]/80 dark:text-[#A1A1AA]/75">
                        {DAY_LABELS_LOWER[idx]}
                      </span>
                      <span
                        className={`mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold leading-none tabular-nums ${
                          isToday
                            ? 'bg-brand-blue text-white'
                            : 'text-[#18181B] dark:text-[#F4F4F5]'
                        }`}
                      >
                        {d.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Body */}
              <div
                className="grid"
                style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
              >
                {/* Time gutter */}
                <div className="relative" style={{ height: gridHeight }}>
                  {visibleHalfMins.map((min, i) => {
                    if (min % 60 !== 0) return null;
                    return (
                      <span
                        key={min}
                        className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/70 tabular-nums dark:text-[#A1A1AA]/60"
                        style={{ top: i === 0 ? 2 : i * HALF_ROW_PX - 5 }}
                      >
                        {formatMinutes(min)}
                      </span>
                    );
                  })}
                  <span
                    className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/55 tabular-nums dark:text-[#A1A1AA]/45"
                    style={{ top: gridHeight - 10 }}
                  >
                    {formatMinutes(endMinBound)}
                  </span>
                </div>

                {/* Day Columns */}
                {weekDates.map((iso) => {
                  const dayBlocks = weekBlocks.filter((b) => b.date === iso);
                  return (
                    <div
                      key={iso}
                      className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                      style={{ height: gridHeight }}
                    >
                      {visibleHalfMins.map((min, i) => {
                        const isHalf = min % 60 !== 0;
                        return (
                          <button
                            key={min}
                            type="button"
                            onClick={() => openAddModal(iso, min)}
                            aria-label={`Ajouter un bloc le ${iso} à ${formatMinutes(min)}`}
                            style={{ top: i * HALF_ROW_PX, height: HALF_ROW_PX }}
                            className={`absolute inset-x-0 bg-transparent transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${
                              isHalf
                                ? 'border-b border-black/[0.09] dark:border-white/[0.08]'
                                : 'border-b border-dashed border-black/[0.04] dark:border-white/[0.04]'
                            }`}
                          />
                        );
                      })}

                      {dayBlocks.map((b) => {
                        const clampedStart = Math.max(b.startMin, startMinBound);
                        const clampedEnd = Math.min(b.endMin, endMinBound);
                        if (clampedEnd <= clampedStart) return null;
                        const top = ((clampedStart - startMinBound) / 30) * HALF_ROW_PX + 1;
                        const height = Math.max(
                          HALF_ROW_PX - 2,
                          ((clampedEnd - clampedStart) / 30) * HALF_ROW_PX - 2
                        );
                        const meta = getCategoryMeta(b.category);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => openEditModal(b)}
                            style={{ top, height }}
                            title={`${b.title} (${formatMinutesCompact(b.startMin)}–${formatMinutesCompact(b.endMin)})`}
                            className={`absolute inset-x-[2px] z-10 flex flex-col items-start justify-start overflow-hidden rounded-[6px] px-1.5 py-0.5 text-left transition-opacity hover:opacity-95 ${meta.blockClass} ${
                              b.done ? 'opacity-55 line-through' : ''
                            }`}
                          >
                            <span className="truncate text-[10px] font-semibold leading-tight">
                              {b.title}
                            </span>
                            {height >= 30 && (
                              <span className="truncate font-mono text-[9px] leading-tight opacity-85 tabular-nums">
                                {formatMinutesCompact(b.startMin)}–{formatMinutesCompact(b.endMin)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Weekly Priorities / Discipline Panel */}
        <aside className="hub-card space-y-3 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-fg-strong">
              Priorités de la semaine
            </h3>
            <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
              {goalsDoneCount}/{weekGoals.length} atteints
            </span>
          </div>

          <form onSubmit={handleAddGoal} className="space-y-2">
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Ex. Finir le schéma KiCad"
              className="hub-input h-9 py-1.5 text-xs"
            />
            <div className="flex items-center gap-1.5">
              <select
                value={goalCategory}
                onChange={(e) => setGoalCategory(e.target.value as PlannerCategory)}
                className="hub-select h-8 min-w-0 flex-1 py-1 text-[11px]"
                aria-label="Catégorie d’objectif"
              >
                {PLANNER_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="hub-btn-blue h-8 shrink-0 px-3 text-xs">
                Ajouter
              </button>
            </div>
          </form>

          <ul className="space-y-1.5">
            {weekGoals.length === 0 ? (
              <li className="py-3 text-center text-xs text-fg-subtle">
                Aucun objectif défini pour cette semaine.
              </li>
            ) : (
              weekGoals.map((goal) => {
                const meta = getCategoryMeta(goal.category);
                return (
                  <li
                    key={goal.id}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface-deep/60 px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleGoal(goal.id)}
                      aria-label={goal.done ? 'Marquer non atteint' : 'Marquer atteint'}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        goal.done
                          ? 'border-brand-blue bg-brand-blue text-white'
                          : 'border-line-strong bg-transparent'
                      }`}
                    >
                      {goal.done && <Check className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-xs font-medium ${
                          goal.done ? 'text-fg-subtle line-through' : 'text-fg-strong'
                        }`}
                      >
                        {goal.title}
                      </p>
                      <span className="font-mono text-[9px] text-fg-subtle">{meta.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(goal.id)}
                      aria-label="Supprimer l’objectif"
                      className="rounded p-1 text-fg-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>
      </div>

      {/* Add / Edit Modal (createPortal) */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingBlock ? 'Modifier le bloc' : 'Ajouter un bloc'}
              className="relative flex max-h-[88vh] w-full max-w-[460px] flex-col overflow-hidden rounded-[20px] border border-black/10 bg-white shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618]"
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h3 className="font-display text-base font-bold text-fg-strong">
                  {editingBlock ? 'Modifier le bloc' : 'Ajouter un bloc'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Fermer"
                  className="rounded-full p-1.5 text-fg-muted hover:bg-fg/[0.06] hover:text-fg-strong"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveBlock}
                className="modal-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
              >
                <div>
                  <label className="hub-label">Titre *</label>
                  <input
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex : Électrotechnique, Révision TP…"
                    className="hub-input h-9 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="hub-label">Catégorie</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PLANNER_CATEGORIES.map((c) => {
                      const active = formCategory === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setFormCategory(c.id)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-opacity ${c.chipClass} ${
                            active ? 'ring-2 ring-fg-strong ring-offset-1 ring-offset-surface' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-3 sm:col-span-1">
                    <label className="hub-label">Date</label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="hub-input h-9 py-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="hub-label">Début</label>
                    <select
                      value={formStartMin}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setFormStartMin(nextStart);
                        if (formEndMin <= nextStart) setFormEndMin(Math.min(1380, nextStart + 60));
                      }}
                      className="hub-select h-9 py-1 font-mono text-xs"
                    >
                      {TIME_OPTIONS_MIN.map((m) => (
                        <option key={m} value={m}>
                          {formatMinutes(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="hub-label">Fin</label>
                    <select
                      value={formEndMin}
                      onChange={(e) => setFormEndMin(Number(e.target.value))}
                      className="hub-select h-9 py-1 font-mono text-xs"
                    >
                      {TIME_OPTIONS_MIN.filter((m) => m > formStartMin).map((m) => (
                        <option key={m} value={m}>
                          {formatMinutes(m)}
                        </option>
                      ))}
                      <option value={1380}>23:00</option>
                    </select>
                  </div>
                </div>

                {!editingBlock && (
                  <div className="space-y-1.5">
                    <label className="hub-label">Répéter sur la semaine (optionnel)</label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_LABELS_SHORT.map((lbl, idx) => {
                        const checked = repeatDays.includes(idx);
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() =>
                              setRepeatDays((prev) =>
                                checked ? prev.filter((x) => x !== idx) : [...prev, idx]
                              )
                            }
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              checked
                                ? 'border-brand-blue bg-brand-blue text-white'
                                : 'border-line bg-surface-deep text-fg-muted hover:text-fg-strong'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="hub-label">Lieu (optionnel)</label>
                  <input
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="Ex : Salle B204, Labo…"
                    className="hub-input h-9 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="hub-label">Note (optionnel)</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="hub-input resize-none text-xs"
                  />
                </div>

                {editingBlock && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-strong">
                    <input
                      type="checkbox"
                      checked={formDone}
                      onChange={(e) => setFormDone(e.target.checked)}
                      className="h-4 w-4 rounded accent-brand-blue"
                    />
                    Marquer comme fait
                  </label>
                )}

                {formError && <p className="text-xs text-danger">{formError}</p>}

                {/* Export links for existing block */}
                {editingBlock && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    <a
                      href={buildPlannerBlockGoogleUrl(editingBlock)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hub-btn-secondary px-3 py-1.5 text-xs"
                    >
                      Ajouter à Google Agenda
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadPlannerBlockIcs(editingBlock, reminderPreset)}
                      className="hub-btn-secondary px-3 py-1.5 text-xs"
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Télécharger .ics
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateBlock(editingBlock)}
                      className="hub-btn-secondary px-3 py-1.5 text-xs"
                    >
                      <Copy className="h-3 w-3" />
                      Dupliquer
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  {editingBlock ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteBlock(editingBlock.id)}
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="hub-btn-secondary px-4 py-1.5 text-xs"
                    >
                      Annuler
                    </button>
                    <button type="submit" className="hub-btn-blue px-4 py-1.5 text-xs">
                      {editingBlock ? 'Enregistrer' : 'Ajouter'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Subtle local toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[110] -translate-x-1/2 rounded-full border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-fg-strong shadow-lg animate-appear">
          {toast}
        </div>
      )}
    </div>
  );
};
