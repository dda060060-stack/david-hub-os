import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpenCheck,
  Edit3,
  Minus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Notebook, NotebookStatus } from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import { SpotlightCard } from './SpotlightCard';
import { formatFrenchDate, getTodayKey } from '../utils/date';

const STATUS_META: Record<NotebookStatus, { label: string; cls: string; bar: string }> = {
  a_revoir: {
    label: 'À revoir',
    cls: 'border-line-strong bg-fg/[0.04] text-fg-muted',
    bar: 'bg-fg-subtle',
  },
  en_cours: {
    label: 'En cours',
    cls: 'border-line-strong bg-fg/[0.08] text-fg-strong',
    bar: 'bg-fg-strong',
  },
  maitrise: {
    label: 'Maîtrisé',
    cls: 'border-fg-strong bg-fg-strong text-ink',
    bar: 'bg-fg-strong',
  },
};

export const NotebookModule: React.FC = () => {
  const {
    data,
    user,
    setAuthModalOpen,
    addNotebook,
    updateNotebook,
    deleteNotebook,
    updatePersonalLinks,
  } = useHub();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<NotebookStatus | 'all'>('all');

  // Private per-user personal links state
  const savedNotebookUrl = data.personalLinks?.notebookLmUrl?.trim() ?? '';
  const savedChannelUrl = data.personalLinks?.channelUrl?.trim() ?? '';
  const [editingLinks, setEditingLinks] = useState(false);
  const [linkNotebook, setLinkNotebook] = useState(savedNotebookUrl);
  const [linkChannel, setLinkChannel] = useState(savedChannelUrl);
  const [linkError, setLinkError] = useState<string | null>(null);

  const isSafeHttpsUrl = (raw: string): boolean => {
    if (!raw.trim()) return true;
    try {
      const parsed = new URL(raw.trim());
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const handleSaveLinks = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeHttpsUrl(linkNotebook) || !isSafeHttpsUrl(linkChannel)) {
      setLinkError('Veuillez saisir des adresses valides commençant par https://');
      return;
    }
    setLinkError(null);
    updatePersonalLinks({
      notebookLmUrl: linkNotebook.trim() || undefined,
      channelUrl: linkChannel.trim() || undefined,
    });
    setEditingLinks(false);
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Notebook | null>(null);
  const [form, setForm] = useState<Omit<Notebook, 'id'>>({
    title: '',
    subject: '',
    url: '',
    status: 'en_cours',
    chaptersMastered: 0,
    chaptersTotal: 8,
    notes: '',
    lastReviewed: getTodayKey(),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.notebooks.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        (n.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.notebooks, search, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({
      title: '',
      subject: '',
      url: '',
      status: 'en_cours',
      chaptersMastered: 0,
      chaptersTotal: 8,
      notes: '',
      lastReviewed: getTodayKey(),
    });
    setModalOpen(true);
  };

  const openEdit = (nb: Notebook) => {
    setEditing(nb);
    setForm({
      title: nb.title,
      subject: nb.subject,
      url: nb.url,
      status: nb.status,
      chaptersMastered: nb.chaptersMastered,
      chaptersTotal: nb.chaptersTotal,
      notes: nb.notes ?? '',
      lastReviewed: nb.lastReviewed ?? getTodayKey(),
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const total = Math.max(1, form.chaptersTotal);
    const mastered = Math.min(total, Math.max(0, form.chaptersMastered));
    const payload = { ...form, chaptersTotal: total, chaptersMastered: mastered };
    if (editing) updateNotebook(editing.id, payload);
    else addNotebook(payload);
    setModalOpen(false);
  };

  const adjustChapter = (nb: Notebook, delta: number) => {
    const next = Math.min(nb.chaptersTotal, Math.max(0, nb.chaptersMastered + delta));
    const nextStatus: NotebookStatus =
      next >= nb.chaptersTotal ? 'maitrise' : next === 0 ? 'a_revoir' : 'en_cours';
    updateNotebook(nb.id, {
      chaptersMastered: next,
      status: nextStatus,
      lastReviewed: getTodayKey(),
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display flex items-center gap-2.5 text-2xl font-extrabold text-fg-strong">
            <BookOpenCheck className="h-6 w-6 shrink-0 text-accent" />
            <span className="truncate">NotebookLM</span>
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Accès en un clic à vos carnets de révision et suivi précis des chapitres maîtrisés.
          </p>
        </div>
        <button type="button" onClick={openNew} className="hub-btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          Nouveau carnet
        </button>
      </header>

      {/* Private Per-User NotebookLM & Channel Links */}
      <SpotlightCard as="section" className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-fg-strong">Mes raccourcis privés</h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Vos liens NotebookLM et de chaîne restent strictement privés sur votre compte.
            </p>
          </div>
          {user && !editingLinks && (savedNotebookUrl || savedChannelUrl) && (
            <button
              type="button"
              onClick={() => {
                setLinkNotebook(savedNotebookUrl);
                setLinkChannel(savedChannelUrl);
                setLinkError(null);
                setEditingLinks(true);
              }}
              className="hub-btn-secondary py-1.5 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Modifier
            </button>
          )}
        </div>

        {!user ? (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-line bg-[#18181B] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-fg-muted">
              Connectez-vous pour enregistrer votre propre carnet NotebookLM ou votre chaîne.
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hub-btn-primary shrink-0 py-2 text-xs"
            >
              Se connecter
            </button>
          </div>
        ) : editingLinks || (!savedNotebookUrl && !savedChannelUrl) ? (
          <form onSubmit={handleSaveLinks} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="hub-label">Lien NotebookLM personnel (https://)</label>
                <input
                  type="url"
                  value={linkNotebook}
                  onChange={(e) => setLinkNotebook(e.target.value)}
                  placeholder="https://..."
                  className="hub-input font-mono text-xs"
                />
              </div>
              <div>
                <label className="hub-label">Lien de votre chaîne (https://)</label>
                <input
                  type="url"
                  value={linkChannel}
                  onChange={(e) => setLinkChannel(e.target.value)}
                  placeholder="https://..."
                  className="hub-input font-mono text-xs"
                />
              </div>
            </div>
            {linkError && (
              <p className="rounded-xl border border-line-strong bg-[#18181B] px-3 py-2 text-xs text-fg">
                {linkError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {(savedNotebookUrl || savedChannelUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLinks(false);
                    setLinkError(null);
                  }}
                  className="hub-btn-secondary py-2 text-xs"
                >
                  Annuler
                </button>
              )}
              <button type="submit" className="hub-btn-primary py-2 text-xs">
                Enregistrer
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2.5">
            {savedNotebookUrl && (
              <div className="inline-flex items-center gap-1 rounded-full border border-line bg-[#18181B] p-1 pl-3.5">
                <a
                  href={savedNotebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-arrow inline-flex items-center gap-1.5 text-xs font-medium text-fg-strong hover:underline"
                >
                  Mon NotebookLM
                  <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => updatePersonalLinks({ notebookLmUrl: undefined })}
                  className="rounded-full p-1 text-fg-subtle hover:text-fg-strong"
                  title="Supprimer ce lien"
                  aria-label="Supprimer le lien NotebookLM"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
            {savedChannelUrl && (
              <div className="inline-flex items-center gap-1 rounded-full border border-line bg-[#18181B] p-1 pl-3.5">
                <a
                  href={savedChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-arrow inline-flex items-center gap-1.5 text-xs font-medium text-fg-strong hover:underline"
                >
                  Ma chaîne
                  <ArrowUpRight className="link-arrow-icon h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => updatePersonalLinks({ channelUrl: undefined })}
                  className="rounded-full p-1 text-fg-subtle hover:text-fg-strong"
                  title="Supprimer ce lien"
                  aria-label="Supprimer le lien de chaîne"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </SpotlightCard>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un carnet, une matière…"
            className="hub-input rounded-full pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'a_revoir', 'en_cours', 'maitrise'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium transition-colors ${
                statusFilter === st
                  ? 'border-accent/40 bg-accent/15 text-accent'
                  : 'border-line bg-surface-deep text-fg-muted hover:text-fg-strong'
              }`}
            >
              {st === 'all' ? 'Tous' : STATUS_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="hub-card p-10 text-center text-sm text-fg-muted">
          Aucun carnet trouvé pour ces critères.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((nb) => {
            const pct =
              nb.chaptersTotal > 0 ? Math.round((nb.chaptersMastered / nb.chaptersTotal) * 100) : 0;
            const meta = STATUS_META[nb.status];
            return (
              <SpotlightCard key={nb.id} className="group flex flex-col justify-between p-5">
                <div>
                  {/* Local aspect-video geometric cover (no external hotlink) */}
                  <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-deep">
                    <div
                      className="absolute inset-0 opacity-60"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgb(var(--line-rgb) / 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--line-rgb) / 0.14) 1px, transparent 1px)',
                        backgroundSize: '24px 24px',
                      }}
                    />
                    <div className="relative flex h-full flex-col justify-between p-3.5 transition-transform duration-500 ease-koda-out group-hover:scale-[1.02]">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                        <span className="rounded-full border border-line bg-ink/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-fg-strong tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                          NotebookLM · {nb.subject}
                        </p>
                        <p className="font-display mt-0.5 line-clamp-1 text-base font-bold text-fg-strong">
                          {nb.title}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold text-fg-strong">{nb.title}</h3>
                      <p className="font-mono text-[11px] text-fg-muted">{nb.subject}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEdit(nb)}
                        className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                        title="Modifier"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNotebook(nb.id)}
                        className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-danger/15 hover:text-danger"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {nb.notes && (
                    <p className="mt-3 text-sm leading-relaxed text-fg-muted">{nb.notes}</p>
                  )}

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-fg-muted">
                        Chapitres maîtrisés :{' '}
                        <span className="font-mono font-semibold text-fg-strong tabular-nums">
                          {nb.chaptersMastered}/{nb.chaptersTotal}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-fg-strong tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-fg/[0.1]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ease-koda-out ${meta.bar}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustChapter(nb, -1)}
                      disabled={nb.chaptersMastered <= 0}
                      className="rounded-full border border-line bg-surface-deep p-1.5 text-fg transition-colors hover:border-line-strong disabled:opacity-35"
                      title="Retirer un chapitre"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustChapter(nb, 1)}
                      disabled={nb.chaptersMastered >= nb.chaptersTotal}
                      className="rounded-full border border-line bg-surface-deep p-1.5 text-fg transition-colors hover:border-line-strong disabled:opacity-35"
                      title="Valider un chapitre"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    {nb.lastReviewed && (
                      <span className="ml-2 font-mono text-[11px] text-fg-subtle">
                        Vu {formatFrenchDate(nb.lastReviewed)}
                      </span>
                    )}
                  </div>

                  {user && nb.url && nb.url.startsWith('https://') ? (
                    <a
                      href={nb.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pill-koda inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-fg-strong px-4 py-1.5 text-xs font-semibold text-ink hover:bg-fg"
                    >
                      Ouvrir
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => (user ? openEdit(nb) : setAuthModalOpen(true))}
                      className="hub-chip transition-colors hover:border-line-strong hover:text-fg-strong"
                    >
                      {user ? 'Ajouter un lien' : 'Lien privé'}
                    </button>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {/* Notebook Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier le carnet' : 'Nouveau carnet NotebookLM'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="hub-label">Titre du carnet *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex : Formation en Automatisme"
              className="hub-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="hub-label">Matière *</label>
              <input
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Ex : Automatisme & API"
                className="hub-input"
              />
            </div>
            <div>
              <label className="hub-label">Statut</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as NotebookStatus })}
                className="hub-select"
              >
                <option value="a_revoir">À revoir</option>
                <option value="en_cours">En cours</option>
                <option value="maitrise">Maîtrisé</option>
              </select>
            </div>
          </div>
          <div>
            <label className="hub-label">Lien privé NotebookLM (optionnel, https://)</label>
            <input
              type="url"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://..."
              className="hub-input font-mono text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="hub-label">Chapitres maîtrisés</label>
              <input
                type="number"
                min={0}
                value={form.chaptersMastered}
                onChange={(e) =>
                  setForm({ ...form, chaptersMastered: Number(e.target.value) || 0 })
                }
                className="hub-input font-mono"
              />
            </div>
            <div>
              <label className="hub-label">Total chapitres</label>
              <input
                type="number"
                min={1}
                value={form.chaptersTotal}
                onChange={(e) =>
                  setForm({ ...form, chaptersTotal: Math.max(1, Number(e.target.value) || 1) })
                }
                className="hub-input font-mono"
              />
            </div>
          </div>
          <div>
            <label className="hub-label">Notes clés / Sources</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Résumé des PDF importés, questions à explorer…"
              className="hub-input resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" className="hub-btn-primary">
              {editing ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
