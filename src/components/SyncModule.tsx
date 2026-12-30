import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Trash2, Users } from 'lucide-react';
import { Meeting, MeetingParticipant, ParticipantMode } from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import {
  ADMIN_EMAIL,
  SYNC_ALL_HALF_HOURS,
  SYNC_EARLY_START_HOUR,
  SYNC_END_HOUR,
  SYNC_EXTENDED_END_HOUR,
  SYNC_START_HOUR,
  computeSlotAvailability,
  computeTopCommonSlots,
  deleteMeetingParticipant,
  deleteMeetingRoom,
  expandStorageSlotsToHalfSet,
  formatDayHeader,
  formatHourRange,
  getOrCreateGuestParticipantId,
  getSlotKey,
  normalizeRoomCode,
  saveMeetingParticipant,
  subscribeMeetingParticipants,
  subscribeMeetingRoom,
  subscribeMeetingsList,
  updateMeetingValidatedSlot,
} from '../services/sync';
import { SyncHome } from './sync/SyncHome';
import { SyncStepPersonal } from './sync/SyncStepPersonal';
import { SyncStepResults } from './sync/SyncStepResults';
import { SyncStepShare } from './sync/SyncStepShare';
import { SyncImportModal } from './sync/SyncImportModal';
import { PersonalPlanner } from './sync/PersonalPlanner';
import { PLANIFICATION_MODE_STORAGE_KEY } from './sync/personalPlannerStorage';
import { DetectedBusySlot, SyncStep, mergeCommonDayRuns } from './sync/types';

interface SyncModuleProps {
  initialRoomCode?: string | null;
  onRoomCodeChange?: (code: string | null) => void;
}

const AI_MAX_WIDTH = 1400;
const AI_QUALITY = 0.82;

async function compressScheduleImage(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const scale = img.width > AI_MAX_WIDTH ? AI_MAX_WIDTH / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossible de préparer la compression image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let mimeType = 'image/webp';
        let dataUrl = canvas.toDataURL(mimeType, AI_QUALITY);
        if (!dataUrl.startsWith('data:image/webp')) {
          mimeType = 'image/jpeg';
          dataUrl = canvas.toDataURL(mimeType, AI_QUALITY);
        }
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        resolve({ dataUrl, base64, mimeType });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Erreur lors de la compression image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire ce fichier image. Utilisez PNG, JPEG ou WebP.'));
    };
    img.src = objectUrl;
  });
}

export const SyncModule: React.FC<SyncModuleProps> = ({ initialRoomCode, onRoomCodeChange }) => {
  const { user, isCloudAvailable, setAuthModalOpen } = useHub();
  const isAdmin = user?.email === ADMIN_EMAIL;

  // Top-level mode switch: Groupe | Mon Planning (persisted in localStorage)
  const [plannerMode, setPlannerMode] = useState<'group' | 'personal'>(() => {
    if (initialRoomCode) return 'group';
    try {
      const saved = localStorage.getItem(PLANIFICATION_MODE_STORAGE_KEY);
      return saved === 'personal' ? 'personal' : 'group';
    } catch {
      return 'group';
    }
  });
  const [createRoomTrigger, setCreateRoomTrigger] = useState(0);
  const [addBlockTrigger, setAddBlockTrigger] = useState(0);

  const handleModeChange = (next: 'group' | 'personal') => {
    setPlannerMode(next);
    try {
      localStorage.setItem(PLANIFICATION_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  // Room selection state
  const [activeCode, setActiveCode] = useState<string | null>(() =>
    initialRoomCode ? normalizeRoomCode(initialRoomCode) : null
  );
  const [activeStep, setActiveStep] = useState<SyncStep>(1);
  const initialStepResolvedRef = useRef<string | null>(null);

  // User/Admin rooms list
  const [myRooms, setMyRooms] = useState<Meeting[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);

  // Active room data
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomNotFound, setRoomNotFound] = useState(false);
  const [participants, setParticipants] = useState<MeetingParticipant[]>([]);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);

  // Active participant form
  const [participantName, setParticipantName] = useState('');
  const [participantAffiliation, setParticipantAffiliation] = useState('');
  const [participantMode, setParticipantMode] = useState<ParticipantMode>('manual');
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const prefilledForRoomRef = useRef<string | null>(null);

  // Drag painting on personal grid
  const isPaintingRef = useRef(false);
  const paintActionRef = useRef<'add' | 'remove'>('add');

  // Results inspector & delete confirmation
  const [inspectedCell, setInspectedCell] = useState<{ dayIndex: number; hour: number } | null>(
    null
  );
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);

  // AI schedule scanner modal state
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiScanning, setAiScanning] = useState(false);
  const [aiCooldownSec, setAiCooldownSec] = useState(0);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotes, setAiNotes] = useState<string | null>(null);
  const [aiDetectedSlots, setAiDetectedSlots] = useState<DetectedBusySlot[] | null>(null);

  // Decrement 8s anti-spam cooldown timer
  useEffect(() => {
    if (aiCooldownSec <= 0) return;
    const t = window.setTimeout(() => setAiCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [aiCooldownSec]);

  // Keep synced with URL deep-link changes
  useEffect(() => {
    if (initialRoomCode) {
      const clean = normalizeRoomCode(initialRoomCode);
      if (clean && clean !== activeCode) {
        setActiveCode(clean);
      }
    }
  }, [initialRoomCode, activeCode]);

  const selectRoom = useCallback(
    (code: string | null) => {
      const clean = code ? normalizeRoomCode(code) : null;
      setActiveCode(clean);
      setActiveStep(1);
      setInspectedCell(null);
      setSaveMessage(null);
      setSaveError(null);
      setRoomNotFound(false);
      setParticipantsLoaded(false);
      prefilledForRoomRef.current = null;
      initialStepResolvedRef.current = null;
      onRoomCodeChange?.(clean);

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (clean) url.searchParams.set('sync', clean);
        else url.searchParams.delete('sync');
        window.history.replaceState({}, '', url.toString());
      }
    },
    [onRoomCodeChange]
  );

  // Subscribe to user's created rooms (or all rooms for admin)
  useEffect(() => {
    if (!isCloudAvailable || !user) {
      setMyRooms([]);
      return;
    }
    setRoomsLoading(true);
    const unsub = subscribeMeetingsList(
      user.uid,
      isAdmin,
      (list) => {
        setMyRooms(list);
        setRoomsLoading(false);
      },
      () => setRoomsLoading(false)
    );
    return () => unsub();
  }, [user, isAdmin, isCloudAvailable]);

  // Subscribe to active room & participants
  useEffect(() => {
    if (!activeCode || !isCloudAvailable) {
      setMeeting(null);
      setParticipants([]);
      setParticipantsLoaded(false);
      return;
    }
    setRoomLoading(true);
    setRoomNotFound(false);
    setParticipantsLoaded(false);

    const unsubRoom = subscribeMeetingRoom(
      activeCode,
      (m) => {
        setMeeting(m);
        setRoomNotFound(!m);
        setRoomLoading(false);
      },
      () => {
        setRoomNotFound(true);
        setRoomLoading(false);
      }
    );

    const unsubParts = subscribeMeetingParticipants(activeCode, (list) => {
      setParticipants(list);
      setParticipantsLoaded(true);
    });

    return () => {
      unsubRoom();
      unsubParts();
    };
  }, [activeCode, isCloudAvailable]);

  const currentParticipantId = useMemo(() => {
    if (!activeCode) return null;
    if (user?.uid) return user.uid;
    return getOrCreateGuestParticipantId(activeCode);
  }, [activeCode, user?.uid]);

  // Pre-fill existing participant record once when entering a room
  useEffect(() => {
    if (!activeCode || !currentParticipantId || !participantsLoaded) return;
    const roomKey = `${activeCode}::${currentParticipantId}`;
    if (prefilledForRoomRef.current === roomKey) return;

    const existing = participants.find((p) => p.id === currentParticipantId);
    if (existing) {
      setParticipantName(existing.name);
      setParticipantAffiliation(existing.affiliation ?? '');
      setParticipantMode(existing.mode);
      setSelectedSlots(expandStorageSlotsToHalfSet(existing.freeSlots));
    } else {
      if (user?.displayName) setParticipantName(user.displayName);
      else if (user?.email) setParticipantName(user.email.split('@')[0]);
      else setParticipantName('');
      setParticipantAffiliation('');
      setParticipantMode('manual');
      setSelectedSlots(new Set());
    }
    prefilledForRoomRef.current = roomKey;
  }, [activeCode, currentParticipantId, participants, participantsLoaded, user]);

  // Smart initial step:
  // - Creator / admin / returning participant -> Step 2 (Résultat du groupe)
  // - New visitor -> Step 1 (Mes dispos)
  useEffect(() => {
    if (!activeCode || !meeting || !participantsLoaded || !currentParticipantId) return;
    if (initialStepResolvedRef.current === activeCode) return;

    const isCreatorOrAdmin = Boolean(user && (meeting.creatorUid === user.uid || isAdmin));
    const hasAlreadyResponded = participants.some((p) => p.id === currentParticipantId);

    setActiveStep(isCreatorOrAdmin || hasAlreadyResponded ? 2 : 1);
    initialStepResolvedRef.current = activeCode;
  }, [activeCode, meeting, participantsLoaded, participants, currentParticipantId, user, isAdmin]);

  // Stop drag painting on global pointerup
  useEffect(() => {
    const stop = () => {
      isPaintingRef.current = false;
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, []);

  const canManageRoom = Boolean(
    user && meeting && (meeting.creatorUid === user.uid || isAdmin)
  );

  // Derived analytics (all expanded to 30-min keys for full backward compatibility)
  const topSlots = useMemo(() => {
    if (!meeting) return [];
    return computeTopCommonSlots(
      participants,
      meeting.durationHours,
      SYNC_EARLY_START_HOUR,
      SYNC_EXTENDED_END_HOUR,
      3
    );
  }, [meeting, participants]);

  const heatmapCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of participants) {
      const seen = expandStorageSlotsToHalfSet(p.freeSlots);
      for (const key of seen) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [participants]);

  const maxCommonCount = useMemo(
    () => Math.max(0, ...Array.from(heatmapCounts.values())),
    [heatmapCounts]
  );

  const planningByDay = useMemo(() => {
    if (!meeting) return [];
    return Array.from({ length: 7 }, (_, d) => ({
      dayIndex: d,
      blocks: mergeCommonDayRuns(
        d,
        heatmapCounts,
        maxCommonCount,
        meeting.validatedSlot,
        SYNC_ALL_HALF_HOURS
      ),
    })).filter((g) => g.blocks.length > 0);
  }, [meeting, heatmapCounts, maxCommonCount]);

  const inspectedDetails = useMemo(() => {
    if (!inspectedCell || !meeting) return null;
    const { availableNames, unavailableNames } = computeSlotAvailability(
      participants,
      inspectedCell.dayIndex,
      inspectedCell.hour,
      0.5
    );
    return {
      dayLabel: formatDayHeader(inspectedCell.dayIndex, meeting.type, meeting.weekStart, false),
      hourLabel: formatHourRange(inspectedCell.hour, 0.5),
      availableNames,
      unavailableNames,
    };
  }, [inspectedCell, meeting, participants]);

  const shareTarget = useMemo(() => {
    if (!meeting) return { slot: null, count: 0, isValidated: false };
    if (meeting.validatedSlot) {
      const stats = computeSlotAvailability(
        participants,
        meeting.validatedSlot.dayIndex,
        meeting.validatedSlot.startHour,
        meeting.validatedSlot.durationHours
      );
      return {
        slot: meeting.validatedSlot,
        count: stats.availableNames.length,
        isValidated: true,
      };
    }
    if (topSlots[0]) {
      return {
        slot: {
          dayIndex: topSlots[0].dayIndex,
          startHour: topSlots[0].startHour,
          durationHours: topSlots[0].durationHours,
        },
        count: topSlots[0].availableCount,
        isValidated: false,
      };
    }
    return { slot: null, count: 0, isValidated: false };
  }, [meeting, participants, topSlots]);

  // Mouse drag painting + touch single-tap handlers
  const toggleSlot = (dayIndex: number, hour: number, force?: 'add' | 'remove') => {
    const key = getSlotKey(dayIndex, hour);
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      const shouldAdd = force ? force === 'add' : !next.has(key);
      if (shouldAdd) next.add(key);
      else next.delete(key);
      return next;
    });
    setParticipantMode((m) => (m === 'ai' ? 'ai' : 'manual'));
  };

  const handlePointerDownCell = (dayIndex: number, hour: number, pointerType: string) => {
    if (pointerType !== 'mouse') return;
    const key = getSlotKey(dayIndex, hour);
    const action = selectedSlots.has(key) ? 'remove' : 'add';
    isPaintingRef.current = true;
    paintActionRef.current = action;
    toggleSlot(dayIndex, hour, action);
  };

  const handlePointerEnterCell = (dayIndex: number, hour: number, pointerType: string) => {
    if (pointerType !== 'mouse' || !isPaintingRef.current) return;
    toggleSlot(dayIndex, hour, paintActionRef.current);
  };

  const handleTapCell = (dayIndex: number, hour: number) => {
    toggleSlot(dayIndex, hour);
  };

  const applyRangeShortcut = (
    targetDay: number | 'all',
    preset: 'morning' | 'afternoon' | 'evening' | 'clear'
  ) => {
    const days = targetDay === 'all' ? [0, 1, 2, 3, 4, 5, 6] : [targetDay];
    if (preset === 'clear') {
      if (targetDay === 'all') {
        setSelectedSlots(new Set());
      } else {
        setSelectedSlots((prev) => {
          const next = new Set(prev);
          for (const h of SYNC_ALL_HALF_HOURS) next.delete(getSlotKey(targetDay, h));
          return next;
        });
      }
      setParticipantMode('manual');
      return;
    }

    const start = preset === 'morning' ? 7 : preset === 'afternoon' ? 13 : 19;
    const end = preset === 'morning' ? 12.5 : preset === 'afternoon' ? 18.5 : 22.5;
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      for (const d of days) {
        for (let h = start; h < end; h += 0.5) {
          next.add(getSlotKey(d, h));
        }
      }
      return next;
    });
    setParticipantMode('manual');
  };

  const applyShortcut = (preset: 'clear' | 'evenings' | 'weekend') => {
    if (preset === 'clear') {
      setSelectedSlots(new Set());
      setParticipantMode('manual');
      return;
    }
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (preset === 'evenings') {
        for (let d = 0; d < 7; d++) {
          for (let h = 18; h < 21; h += 0.5) next.add(getSlotKey(d, h));
        }
      } else if (preset === 'weekend') {
        for (const d of [5, 6]) {
          for (let h = 9; h < 18; h += 0.5) next.add(getSlotKey(d, h));
        }
      }
      return next;
    });
    setParticipantMode('manual');
  };

  const resetAiScanner = () => {
    setAiPreviewUrl(null);
    setAiError(null);
    setAiNotes(null);
    setAiDetectedSlots(null);
  };

  const processScheduleFile = useCallback(async (file: File) => {
    if (aiCooldownSec > 0) {
      setAiError(`Veuillez patienter ${aiCooldownSec}s avant de lancer un nouveau scan.`);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAiError('Format non supporté. Choisissez une capture PNG, JPEG ou WebP.');
      return;
    }
    setAiModalOpen(true);
    setAiError(null);
    setAiNotes(null);
    setAiDetectedSlots(null);
    setAiScanning(true);
    setAiCooldownSec(8);
    setSaveError(null);

    try {
      const { dataUrl, base64, mimeType } = await compressScheduleImage(file);
      setAiPreviewUrl(dataUrl);

      if (base64.length > 2_800_000) {
        setAiError('Image trop volumineuse après compression (max 2 Mo). Recadrez la capture.');
        return;
      }

      const res = await fetch('/api/parse-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        busySlots?: DetectedBusySlot[];
        notes?: string;
        error?: string;
      };

      if (!res.ok) {
        setAiError(
          payload.error ||
            "Impossible d'analyser cette image pour le moment. Vous pouvez cocher manuellement."
        );
        return;
      }

      const busySlots = Array.isArray(payload.busySlots) ? payload.busySlots : [];
      if (payload.notes) setAiNotes(payload.notes);

      if (busySlots.length === 0) {
        setAiDetectedSlots([]);
        setAiError(
          payload.notes ||
            "Aucun créneau de cours lisible n'a été détecté. Vos sélections actuelles sont conservées."
        );
        return;
      }

      const busySet = new Set<string>();
      for (const s of busySlots) {
        for (let h = s.startHour; h < s.endHour; h += 0.5) {
          if (h >= SYNC_START_HOUR && h < SYNC_END_HOUR) {
            busySet.add(getSlotKey(s.dayIndex, h));
          }
        }
      }

      const freeSet = new Set<string>();
      for (let d = 0; d < 7; d++) {
        for (let h = SYNC_START_HOUR; h < SYNC_END_HOUR; h += 0.5) {
          const key = getSlotKey(d, h);
          if (!busySet.has(key)) freeSet.add(key);
        }
      }

      setSelectedSlots(freeSet);
      setParticipantMode('ai');
      setAiDetectedSlots(busySlots);
      setAiModalOpen(false);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Erreur réseau lors de l'analyse. Vos sélections manuelles sont conservées."
      );
    } finally {
      setAiScanning(false);
    }
  }, [aiCooldownSec]);

  const restrictToDaytime = () => {
    setSelectedSlots((prev) => {
      const next = new Set<string>();
      for (const key of prev) {
        const h = Number(key.split('-')[1]);
        if (h >= 8 && h < 20) next.add(key);
      }
      return next;
    });
  };

  const handleSaveParticipation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);
    if (!meeting || !currentParticipantId) return;
    if (participantName.trim().length < 2) {
      setSaveError('Indiquez votre prénom ou pseudo (2 caractères minimum).');
      return;
    }
    setSaving(true);
    try {
      await saveMeetingParticipant(meeting.code, currentParticipantId, {
        name: participantName.trim(),
        affiliation: participantAffiliation.trim(),
        mode: participantMode,
        freeSlots: Array.from(selectedSlots),
      });
      setSaveMessage('Disponibilités enregistrées.');
      setActiveStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer vos disponibilités. Réessayez.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async () => {
    if (!meeting || !canManageRoom) return;
    await deleteMeetingRoom(meeting.code);
    setConfirmDeleteRoom(false);
    selectRoom(null);
  };

  const unifiedHeader = (
    <div className="mx-auto mb-4 flex max-w-[1040px] flex-col gap-3 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-2">
        <span className="hub-chip font-mono">ORGANISATION &amp; TEMPS</span>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg-strong sm:text-4xl lg:whitespace-nowrap">
          Planning perso &amp; collectif
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
          Organisez votre semaine (cours, projets, révisions) et trouvez vite un créneau commun
          pour vos réunions ou événements.
        </p>
      </div>
      {plannerMode === 'personal' ? (
        <button
          type="button"
          onClick={() => setAddBlockTrigger((n) => n + 1)}
          className="hub-btn-blue w-full shrink-0 justify-center rounded-full px-5 py-2.5 text-sm sm:w-auto sm:self-start md:self-auto"
        >
          <Plus className="h-4 w-4" />
          Ajouter un bloc
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setCreateRoomTrigger((n) => n + 1)}
          className="hub-btn-blue w-full shrink-0 justify-center rounded-full px-5 py-2.5 text-sm sm:w-auto sm:self-start md:self-auto"
        >
          <Plus className="h-4 w-4" />
          Créer une salle
        </button>
      )}
    </div>
  );

  const modeToggleBar = (
    <div className="mx-auto mb-4 flex max-w-[1040px] items-center justify-center sm:justify-start">
      <div
        role="tablist"
        aria-label="Mode de planning"
        className="grid w-full grid-cols-2 rounded-full border border-line bg-surface p-1 sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={plannerMode === 'group'}
          onClick={() => handleModeChange('group')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            plannerMode === 'group'
              ? 'bg-brand-blue text-white'
              : 'text-fg-muted hover:text-fg-strong'
          }`}
        >
          Groupe
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={plannerMode === 'personal'}
          onClick={() => handleModeChange('personal')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            plannerMode === 'personal'
              ? 'bg-brand-blue text-white'
              : 'text-fg-muted hover:text-fg-strong'
          }`}
        >
          Mon Planning
        </button>
      </div>
    </div>
  );

  // =========================================================================
  // VIEW: Personal Weekly Planner ("Mon Planning")
  // =========================================================================
  if (plannerMode === 'personal') {
    return (
      <div>
        {unifiedHeader}
        {modeToggleBar}
        <div className="mx-auto max-w-[1040px]">
          <PersonalPlanner addTrigger={addBlockTrigger} hideTopAddButton />
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: Home (no active room)
  // =========================================================================
  if (!activeCode) {
    return (
      <div>
        {unifiedHeader}
        {modeToggleBar}
        <SyncHome
          user={user}
          isAdmin={isAdmin}
          isCloudAvailable={isCloudAvailable}
          myRooms={myRooms}
          roomsLoading={roomsLoading}
          onSelectRoom={selectRoom}
          onOpenAuth={() => setAuthModalOpen(true)}
          createTrigger={createRoomTrigger}
          hideHeader
        />
      </div>
    );
  }

  if (roomLoading) {
    return (
      <div className="mx-auto flex min-h-[45vh] max-w-[1040px] items-center justify-center rounded-2xl border border-line bg-surface/60">
        <span className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
          Chargement de la salle {activeCode}…
        </span>
      </div>
    );
  }

  if (roomNotFound || !meeting) {
    return (
      <div className="mx-auto max-w-[1040px] space-y-6">
        <button
          type="button"
          onClick={() => selectRoom(null)}
          className="hub-btn-secondary px-4 py-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour aux salles
        </button>
        <div className="hub-card p-10 text-center">
          <h1 className="font-display text-2xl font-extrabold text-fg-strong">
            Salle introuvable
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-fg-muted">
            Aucune salle de planification ne correspond au code{' '}
            <span className="font-mono text-fg-strong">{activeCode}</span>. Vérifiez le lien
            partagé ou créez une nouvelle salle.
          </p>
        </div>
      </div>
    );
  }

  const steps: { id: SyncStep; label: string }[] = [
    { id: 1, label: '1. Mes dispos' },
    { id: 2, label: `2. Résultat du groupe (${participants.length})` },
    { id: 3, label: '3. Partager' },
  ];

  return (
    <div>
      {modeToggleBar}
      <div className="mx-auto max-w-[1040px] space-y-5">
      {/* Compact Room Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectRoom(null)}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-subtle transition-colors hover:text-fg-strong"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Salles
            </button>
            <span className="text-fg-subtle/40">/</span>
            <span className="hub-chip-solid font-mono">{meeting.code}</span>
            <span className="hub-chip">
              {meeting.type === 'week' ? `Sem. ${meeting.weekStart ?? '—'}` : 'Récurrent'}
            </span>
            <span className="hub-chip font-mono">{meeting.durationHours}h</span>
            <span className="hub-chip inline-flex items-center gap-1 font-mono">
              <Users className="h-3 w-3" />
              {participants.length}
            </span>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg-strong sm:text-3xl">
            {meeting.title}
          </h1>
          <p className="text-xs text-fg-subtle">
            Organisé par <span className="text-fg-muted">{meeting.creatorName}</span>
          </p>
        </div>

        {canManageRoom && (
          <button
            type="button"
            onClick={() => setConfirmDeleteRoom(true)}
            className="hub-btn-secondary shrink-0 self-start px-3 py-2 text-xs sm:self-auto"
            title="Supprimer la salle"
            aria-label="Supprimer la salle"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Supprimer
          </button>
        )}
      </div>

      {/* Compact 3-Step Navigation Bar */}
      <nav
        aria-label="Étapes de planification"
        className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1"
      >
        {steps.map((step) => {
          const active = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveStep(step.id)}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? 'bg-brand-blue text-white'
                  : 'text-fg-muted hover:bg-fg/[0.05] hover:text-fg-strong'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </nav>

      {/* Active Step Content */}
      {activeStep === 1 && (
        <SyncStepPersonal
          meeting={meeting}
          isSignedIn={Boolean(user)}
          hasSavedRecord={Boolean(
            currentParticipantId && participants.some((p) => p.id === currentParticipantId)
          )}
          participantName={participantName}
          participantAffiliation={participantAffiliation}
          selectedSlots={selectedSlots}
          saving={saving}
          saveError={saveError}
          saveMessage={saveMessage}
          aiDetectedSlots={aiDetectedSlots}
          onNameChange={setParticipantName}
          onAffiliationChange={setParticipantAffiliation}
          onPointerDownCell={handlePointerDownCell}
          onPointerEnterCell={handlePointerEnterCell}
          onTapCell={handleTapCell}
          onApplyRangeShortcut={applyRangeShortcut}
          onOpenImportModal={() => {
            setAiError(null);
            setAiModalOpen(true);
          }}
          onRestrictDaytime={restrictToDaytime}
          onResetAi={resetAiScanner}
          onSubmit={handleSaveParticipation}
        />
      )}

      {activeStep === 2 && (
        <SyncStepResults
          meeting={meeting}
          participants={participants}
          currentParticipantId={currentParticipantId}
          currentUserUid={user?.uid ?? null}
          canManageRoom={canManageRoom}
          topSlots={topSlots}
          heatmapCounts={heatmapCounts}
          maxCommonCount={maxCommonCount}
          planningByDay={planningByDay}
          inspectedCell={inspectedCell}
          inspectedDetails={inspectedDetails}
          onInspectCell={setInspectedCell}
          onValidateSlot={(slot) => {
            if (!canManageRoom) return;
            void updateMeetingValidatedSlot(meeting.code, slot);
          }}
          onDeleteParticipant={(pid) => {
            void deleteMeetingParticipant(meeting.code, pid);
          }}
          onEditPersonal={() => setActiveStep(1)}
          onGoToShare={() => setActiveStep(3)}
        />
      )}

      {activeStep === 3 && (
        <SyncStepShare
          meeting={meeting}
          targetSlot={shareTarget.slot}
          availableCount={shareTarget.count}
          totalParticipants={participants.length}
          isValidated={shareTarget.isValidated}
          onBackToResults={() => setActiveStep(2)}
        />
      )}

      {/* Floating Import / AI Scan Modal */}
      <SyncImportModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        aiScanning={aiScanning}
        aiCooldownSec={aiCooldownSec}
        aiPreviewUrl={aiPreviewUrl}
        aiError={aiError}
        aiNotes={aiNotes}
        onProcessFile={(file) => void processScheduleFile(file)}
        onResetAi={resetAiScanner}
        onApplyShortcut={applyShortcut}
      />

      {/* Delete Room Confirmation Modal */}
      <Modal
        open={confirmDeleteRoom}
        onClose={() => setConfirmDeleteRoom(false)}
        title="Supprimer cette salle ?"
        subtitle={`Le code ${meeting.code} et toutes les réponses associées seront effacés.`}
        maxWidthClass="max-w-md"
      >
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteRoom(false)}
            className="hub-btn-secondary"
          >
            Annuler
          </button>
          <button type="button" onClick={handleDeleteRoom} className="hub-btn-danger">
            <Trash2 className="h-4 w-4" />
            Supprimer
          </button>
        </div>
      </Modal>
      </div>
    </div>
  );
};
