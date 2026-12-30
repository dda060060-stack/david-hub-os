import React, { useEffect, useState } from 'react';
import { CalendarCheck2, Link2, Lock, Plus } from 'lucide-react';
import { Meeting, MeetingDurationHours, MeetingType } from '../../types';
import { Modal } from '../Modal';
import {
  createMeetingRoom,
  formatDayHeader,
  formatHourRange,
  getMeetingRoom,
  getMondayIso,
  normalizeRoomCode,
} from '../../services/sync';
import { User } from 'firebase/auth';

interface SyncHomeProps {
  user: User | null;
  isAdmin: boolean;
  isCloudAvailable: boolean;
  myRooms: Meeting[];
  roomsLoading: boolean;
  onSelectRoom: (code: string) => void;
  onOpenAuth: () => void;
  createTrigger?: number;
  hideHeader?: boolean;
}

export const SyncHome: React.FC<SyncHomeProps> = ({
  user,
  isAdmin,
  isCloudAvailable,
  myRooms,
  roomsLoading,
  onSelectRoom,
  onOpenAuth,
  createTrigger = 0,
  hideHeader = false,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinLoading, setJoinLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (createTrigger <= 0) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    setCreateError(null);
    setCreateOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createTrigger]);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<MeetingType>('week');
  const [newWeekStart, setNewWeekStart] = useState<string>(() => getMondayIso());
  const [newDuration, setNewDuration] = useState<MeetingDurationHours>(2);
  const [newCustomCode, setNewCustomCode] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const clean = normalizeRoomCode(joinInput);
    if (clean.length < 3) {
      setJoinError('Entrez un code de salle valide (ex. TECH-482).');
      return;
    }
    if (!isCloudAvailable) {
      setJoinError('La connexion au service en ligne est requise pour rejoindre une salle.');
      return;
    }
    setJoinLoading(true);
    try {
      const found = await getMeetingRoom(clean);
      if (!found) {
        setJoinError(`Aucune salle trouvée pour le code « ${clean} ».`);
      } else {
        setJoinInput('');
        onSelectRoom(found.code);
      }
    } catch {
      setJoinError('Impossible de vérifier ce code pour le moment.');
    } finally {
      setJoinLoading(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!user) {
      setCreateOpen(false);
      onOpenAuth();
      return;
    }
    if (newTitle.trim().length < 3) {
      setCreateError('Le titre doit contenir au moins 3 caractères.');
      return;
    }
    setCreating(true);
    try {
      const created = await createMeetingRoom({
        title: newTitle.trim(),
        type: newType,
        weekStart: newType === 'week' ? newWeekStart : undefined,
        durationHours: newDuration,
        creatorUid: user.uid,
        creatorName: user.displayName || user.email?.split('@')[0] || 'Organisateur',
        preferredCode: newCustomCode.trim() || undefined,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewCustomCode('');
      onSelectRoom(created.code);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur lors de la création de la salle.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-6">
      {!hideHeader && (
        <div className="flex flex-col gap-4 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <span className="hub-chip font-mono">ORGANISATION &amp; TEMPS</span>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg-strong sm:text-4xl lg:whitespace-nowrap">
              Planning perso &amp; collectif
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
              Organisez votre semaine (cours, projets, révisions) et trouvez vite un créneau commun
              pour vos réunions ou événements.
            </p>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="hub-btn-blue shrink-0 rounded-full px-5 py-2.5 text-sm"
            >
              <Plus className="h-4 w-4" />
              Créer une salle
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hub-btn-secondary shrink-0 rounded-full px-5 py-2.5 text-sm"
            >
              <Lock className="h-4 w-4" />
              Se connecter pour créer
            </button>
          )}
        </div>
      )}

      {/* Join by Code Card */}
      <section className="spotlight hub-card p-6 sm:p-8">
        <div className="max-w-xl space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-fg-strong">
              Rejoindre une salle avec un code
            </h2>
            <p className="mt-1 text-xs text-fg-muted">
              Saisissez le code partagé par l’organisateur (ex.{' '}
              <span className="font-mono text-fg-strong">TECH-482</span>) pour indiquer vos
              disponibilités.
            </p>
          </div>
          <form onSubmit={handleJoinRoom} className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
              placeholder="TECH-482"
              maxLength={16}
              className="hub-input font-mono uppercase tracking-wider sm:max-w-[220px]"
            />
            <button type="submit" disabled={joinLoading} className="hub-btn-blue px-5 py-2.5 text-sm">
              <Link2 className="h-4 w-4" />
              {joinLoading ? 'Recherche…' : 'Rejoindre'}
            </button>
          </form>
          {joinError && <p className="text-xs font-medium text-danger">{joinError}</p>}
        </div>
      </section>

      {/* My Rooms / Admin Rooms */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-fg-strong">
            {isAdmin ? 'Toutes les salles' : 'Mes salles créées'}
          </h2>
          {user && <span className="hub-chip font-mono">{myRooms.length}</span>}
        </div>

        {!user ? (
          <div className="hub-card flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <p className="text-sm text-fg-muted">
              Connectez-vous pour créer vos propres salles de rencontre et retrouver celles que
              vous gérez.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="hub-btn-secondary shrink-0 px-4 py-2 text-xs"
            >
              Mon compte
            </button>
          </div>
        ) : roomsLoading ? (
          <div className="hub-card p-6 text-sm text-fg-subtle">Chargement des salles…</div>
        ) : myRooms.length === 0 ? (
          <div className="hub-card p-6 text-sm text-fg-muted">
            Vous n’avez pas encore créé de salle. Cliquez sur « Créer une salle » pour commencer.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myRooms.map((room) => (
              <button
                key={room.code}
                type="button"
                onClick={() => onSelectRoom(room.code)}
                className="spotlight hub-card flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-line-strong"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="hub-chip-solid font-mono">{room.code}</span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    {room.durationHours}h
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-lg font-bold tracking-tight text-fg-strong">
                    {room.title}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {room.type === 'week'
                      ? `Semaine du ${room.weekStart ?? '—'}`
                      : 'Semaine récurrente'}
                  </p>
                </div>
                {room.validatedSlot ? (
                  <span className="hub-chip-solid inline-flex items-center gap-1">
                    <CalendarCheck2 className="h-3 w-3" />
                    Validé :{' '}
                    {formatDayHeader(room.validatedSlot.dayIndex, room.type, room.weekStart, true)}{' '}
                    {formatHourRange(
                      room.validatedSlot.startHour,
                      room.validatedSlot.durationHours
                    )}
                  </span>
                ) : (
                  <span className="hub-chip">En cours</span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Create Room Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Créer une salle — Planning"
        subtitle="Un lien unique partageable sur WhatsApp sera généré automatiquement."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          <div className="space-y-1.5">
            <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
              Titre de la rencontre *
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ex. Réunion Projet Solaire Inter-Universités"
              className="hub-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Type de planning
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as MeetingType)}
                className="hub-input"
              >
                <option value="week">Semaine précise</option>
                <option value="recurring">Semaine récurrente</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Durée souhaitée
              </label>
              <select
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value) as MeetingDurationHours)}
                className="hub-input"
              >
                <option value={1}>1 heure</option>
                <option value={2}>2 heures</option>
                <option value={3}>3 heures</option>
              </select>
            </div>
          </div>

          {newType === 'week' && (
            <div className="space-y-1.5">
              <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Lundi de la semaine
              </label>
              <input
                type="date"
                required
                value={newWeekStart}
                onChange={(e) => setNewWeekStart(e.target.value)}
                className="hub-input font-mono"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
              Code personnalisé (optionnel)
            </label>
            <input
              type="text"
              maxLength={16}
              value={newCustomCode}
              onChange={(e) => setNewCustomCode(e.target.value.toUpperCase())}
              placeholder="Laissez vide pour auto (ex. TECH-482)"
              className="hub-input font-mono uppercase"
            />
          </div>

          {createError && (
            <p className="rounded-xl border border-line-strong bg-surface-deep px-3 py-2 text-xs text-danger">
              {createError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="hub-btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={creating} className="hub-btn-blue">
              <Plus className="h-4 w-4" />
              {creating ? 'Création…' : 'Créer la salle'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
