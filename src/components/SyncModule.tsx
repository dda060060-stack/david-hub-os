import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  ScanLine,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  Meeting,
  MeetingDurationHours,
  MeetingParticipant,
  MeetingType,
  ParticipantMode,
} from '../types';
import { useHub } from '../context/HubContext';
import { Modal } from './Modal';
import {
  ADMIN_EMAIL,
  SYNC_DAYS,
  SYNC_DAYS_SHORT,
  SYNC_END_HOUR,
  SYNC_HOURS,
  SYNC_START_HOUR,
  buildWhatsappRecap,
  computeFreeSlotsFromCourses,
  computeSlotAvailability,
  computeTopCommonSlots,
  createMeetingRoom,
  deleteMeetingParticipant,
  deleteMeetingRoom,
  formatDayHeader,
  formatHourRange,
  getMeetingRoom,
  getMeetingShareUrl,
  getMondayIso,
  getOrCreateGuestParticipantId,
  getSlotKey,
  normalizeRoomCode,
  saveMeetingParticipant,
  subscribeMeetingParticipants,
  subscribeMeetingRoom,
  subscribeMeetingsList,
  updateMeetingValidatedSlot,
} from '../services/sync';

interface SyncModuleProps {
  initialRoomCode?: string | null;
  onRoomCodeChange?: (code: string | null) => void;
}

const MODE_LABELS: Record<ParticipantMode, string> = {
  manual: 'Manuel',
  academic: 'Académique',
  ai: 'IA',
};

interface DetectedBusySlot {
  dayIndex: number;
  startHour: number;
  endHour: number;
  label: string;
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
      reject(new Error("Impossible de lire ce fichier image. Utilisez PNG, JPEG ou WebP."));
    };
    img.src = objectUrl;
  });
}

function getHeatmapCellStyle(count: number, total: number): React.CSSProperties {
  if (total <= 0 || count <= 0) {
    return { opacity: 1 };
  }
  const ratio = count / total;
  // Pure monochrome alpha scale using CSS currentColor-compatible rgb(--fg-strong)
  // Dark mode: --fg-strong is white (255 255 255); Light mode: --fg-strong is black (0 0 0)
  const alpha = Math.min(0.92, 0.14 + ratio * 0.78);
  return {
    backgroundColor: `rgb(var(--fg-strong) / ${alpha.toFixed(2)})`,
  };
}

export const SyncModule: React.FC<SyncModuleProps> = ({ initialRoomCode, onRoomCodeChange }) => {
  const { user, data, isCloudAvailable, setAuthModalOpen } = useHub();
  const isAdmin = user?.email === ADMIN_EMAIL;

  // Room selection state
  const [activeCode, setActiveCode] = useState<string | null>(() =>
    initialRoomCode ? normalizeRoomCode(initialRoomCode) : null
  );
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinLoading, setJoinLoading] = useState(false);

  // User/Admin rooms list
  const [myRooms, setMyRooms] = useState<Meeting[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);

  // Create room modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<MeetingType>('week');
  const [newWeekStart, setNewWeekStart] = useState<string>(() => getMondayIso());
  const [newDuration, setNewDuration] = useState<MeetingDurationHours>(2);
  const [newCustomCode, setNewCustomCode] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Active room data
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomNotFound, setRoomNotFound] = useState(false);
  const [participants, setParticipants] = useState<MeetingParticipant[]>([]);

  // Active participant form
  const [participantName, setParticipantName] = useState('');
  const [participantAffiliation, setParticipantAffiliation] = useState('');
  const [participantMode, setParticipantMode] = useState<ParticipantMode>('manual');
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const prefilledForRoomRef = useRef<string | null>(null);

  // Drag painting on availability grid
  const isPaintingRef = useRef(false);
  const paintActionRef = useRef<'add' | 'remove'>('add');

  // Heatmap inspection
  const [inspectedCell, setInspectedCell] = useState<{ dayIndex: number; hour: number } | null>(
    null
  );

  // Copy feedback & delete confirmation
  const [copyFeedback, setCopyFeedback] = useState<'link' | 'whatsapp' | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);

  // AI schedule scanner state (Choix B)
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiDragging, setAiDragging] = useState(false);
  const [aiScanning, setAiScanning] = useState(false);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotes, setAiNotes] = useState<string | null>(null);
  const [aiDetectedSlots, setAiDetectedSlots] = useState<DetectedBusySlot[] | null>(null);
  const aiFileInputRef = useRef<HTMLInputElement>(null);

  // Close import modal on Escape & lock body scroll
  useEffect(() => {
    if (!aiPanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAiPanelOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [aiPanelOpen]);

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
      setInspectedCell(null);
      setSaveMessage(null);
      setSaveError(null);
      setRoomNotFound(false);
      prefilledForRoomRef.current = null;
      onRoomCodeChange?.(clean);

      // Keep URL query param in sync without page reload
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
      () => {
        setRoomsLoading(false);
      }
    );
    return () => unsub();
  }, [user, isAdmin, isCloudAvailable]);

  // Subscribe to active room & participants
  useEffect(() => {
    if (!activeCode || !isCloudAvailable) {
      setMeeting(null);
      setParticipants([]);
      return;
    }
    setRoomLoading(true);
    setRoomNotFound(false);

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
    });

    return () => {
      unsubRoom();
      unsubParts();
    };
  }, [activeCode, isCloudAvailable]);

  // Determine current participantId (Firebase UID if signed in, otherwise guest UUID per room)
  const currentParticipantId = useMemo(() => {
    if (!activeCode) return null;
    if (user?.uid) return user.uid;
    return getOrCreateGuestParticipantId(activeCode);
  }, [activeCode, user?.uid]);

  // Pre-fill existing participant record once when entering a room
  useEffect(() => {
    if (!activeCode || !currentParticipantId) return;
    if (prefilledForRoomRef.current === `${activeCode}::${currentParticipantId}`) return;

    const existing = participants.find((p) => p.id === currentParticipantId);
    if (existing) {
      setParticipantName(existing.name);
      setParticipantAffiliation(existing.affiliation ?? '');
      setParticipantMode(existing.mode);
      setSelectedSlots(new Set(existing.freeSlots || []));
      prefilledForRoomRef.current = `${activeCode}::${currentParticipantId}`;
    } else if (participants.length >= 0 && !roomLoading) {
      // Default name from signed-in profile if empty
      if (user?.displayName) setParticipantName(user.displayName);
      else if (user?.email) setParticipantName(user.email.split('@')[0]);
      else setParticipantName('');
      setParticipantAffiliation('');
      setParticipantMode('manual');
      setSelectedSlots(new Set());
      prefilledForRoomRef.current = `${activeCode}::${currentParticipantId}`;
    }
  }, [activeCode, currentParticipantId, participants, roomLoading, user]);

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

  // Top 3 common consecutive slots
  const topSlots = useMemo(() => {
    if (!meeting) return [];
    return computeTopCommonSlots(
      participants,
      meeting.durationHours,
      meeting.startHour || SYNC_START_HOUR,
      meeting.endHour || SYNC_END_HOUR,
      3
    );
  }, [meeting, participants]);

  // Unit-hour heatmap counts map: "dayIndex-hour" -> count
  const heatmapCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of participants) {
      const seen = new Set(p.freeSlots || []);
      for (const key of seen) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [participants]);

  const inspectedDetails = useMemo(() => {
    if (!inspectedCell || !meeting) return null;
    const { availableNames, unavailableNames } = computeSlotAvailability(
      participants,
      inspectedCell.dayIndex,
      inspectedCell.hour,
      1
    );
    return {
      dayLabel: formatDayHeader(inspectedCell.dayIndex, meeting.type, meeting.weekStart, false),
      hourLabel: formatHourRange(inspectedCell.hour, 1),
      availableNames,
      unavailableNames,
    };
  }, [inspectedCell, meeting, participants]);

  const validatedSlotStats = useMemo(() => {
    if (!meeting?.validatedSlot) return null;
    const { availableNames, unavailableNames } = computeSlotAvailability(
      participants,
      meeting.validatedSlot.dayIndex,
      meeting.validatedSlot.startHour,
      meeting.validatedSlot.durationHours
    );
    return {
      availableNames,
      unavailableNames,
      count: availableNames.length,
      total: participants.length,
      ratio:
        participants.length > 0
          ? Math.round((availableNames.length / participants.length) * 100)
          : 0,
    };
  }, [meeting, participants]);

  // Handlers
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
        selectRoom(found.code);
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
      setAuthModalOpen(true);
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
      selectRoom(created.code);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur lors de la création de la salle.');
    } finally {
      setCreating(false);
    }
  };

  const toggleSlot = (dayIndex: number, hour: number, force?: 'add' | 'remove') => {
    const key = getSlotKey(dayIndex, hour);
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      const shouldAdd = force ? force === 'add' : !next.has(key);
      if (shouldAdd) next.add(key);
      else next.delete(key);
      return next;
    });
    setParticipantMode((m) => (m === 'academic' ? 'academic' : 'manual'));
  };

  const handlePointerDownCell = (dayIndex: number, hour: number) => {
    const key = getSlotKey(dayIndex, hour);
    const action = selectedSlots.has(key) ? 'remove' : 'add';
    isPaintingRef.current = true;
    paintActionRef.current = action;
    toggleSlot(dayIndex, hour, action);
  };

  const handlePointerEnterCell = (dayIndex: number, hour: number) => {
    if (!isPaintingRef.current) return;
    toggleSlot(dayIndex, hour, paintActionRef.current);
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
          for (let h = 18; h <= 20; h++) next.add(getSlotKey(d, h));
        }
      } else if (preset === 'weekend') {
        for (const d of [5, 6]) {
          for (let h = 9; h <= 17; h++) next.add(getSlotKey(d, h));
        }
      }
      return next;
    });
    setParticipantMode('manual');
  };

  const handleImportAcademic = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!data.courses || data.courses.length === 0) {
      setSaveError('Votre planning Académique est vide. Ajoutez vos cours dans l’onglet Académique.');
      return;
    }
    const free = computeFreeSlotsFromCourses(data.courses);
    setSelectedSlots(new Set(free));
    setParticipantMode('academic');
    setSaveError(null);
    setSaveMessage(
      `${data.courses.length} cours convertis en indisponibilités. Ajustez si besoin puis enregistrez.`
    );
  };

  const resetAiScanner = () => {
    setAiPreviewUrl(null);
    setAiError(null);
    setAiNotes(null);
    setAiDetectedSlots(null);
    if (aiFileInputRef.current) aiFileInputRef.current.value = '';
  };

  const processScheduleFile = useCallback(async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAiError('Format non supporté. Choisissez une capture PNG, JPEG ou WebP.');
      return;
    }
    setAiPanelOpen(true);
    setAiError(null);
    setAiNotes(null);
    setAiDetectedSlots(null);
    setAiScanning(true);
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
        for (let h = s.startHour; h < s.endHour; h++) {
          if (h >= SYNC_START_HOUR && h < SYNC_END_HOUR) {
            busySet.add(getSlotKey(s.dayIndex, h));
          }
        }
      }

      const freeSet = new Set<string>();
      for (let d = 0; d < 7; d++) {
        for (const h of SYNC_HOURS) {
          const key = getSlotKey(d, h);
          if (!busySet.has(key)) freeSet.add(key);
        }
      }

      setSelectedSlots(freeSet);
      setParticipantMode('ai');
      setAiDetectedSlots(busySlots);
      setSaveMessage(
        `${busySlots.length} créneau${busySlots.length > 1 ? 'x' : ''} de cours détecté${busySlots.length > 1 ? 's' : ''}. Vérifiez la grille avant d'enregistrer.`
      );
      setAiPanelOpen(false);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Erreur réseau lors de l'analyse. Vos sélections manuelles sont conservées."
      );
    } finally {
      setAiScanning(false);
    }
  }, []);

  const handlePasteSchedule = useCallback(
    (e: React.ClipboardEvent) => {
      if (!aiPanelOpen || aiScanning) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void processScheduleFile(file);
            break;
          }
        }
      }
    },
    [aiPanelOpen, aiScanning, processScheduleFile]
  );

  const restrictToDaytime = () => {
    setSelectedSlots((prev) => {
      const next = new Set<string>();
      for (const key of prev) {
        const parts = key.split('-');
        const h = Number(parts[1]);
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
      setSaveMessage('Vos disponibilités ont été enregistrées et synchronisées.');
    } catch {
      setSaveError('Impossible d’enregistrer vos disponibilités. Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateSlot = async (slot: {
    dayIndex: number;
    startHour: number;
    durationHours: number;
  } | null) => {
    if (!meeting || !canManageRoom) return;
    await updateMeetingValidatedSlot(meeting.code, slot);
  };

  const handleDeleteParticipant = async (pid: string) => {
    if (!meeting) return;
    await deleteMeetingParticipant(meeting.code, pid);
  };

  const handleDeleteRoom = async () => {
    if (!meeting || !canManageRoom) return;
    await deleteMeetingRoom(meeting.code);
    setConfirmDeleteRoom(false);
    selectRoom(null);
  };

  const copyText = async (text: string, type: 'link' | 'whatsapp') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopyFeedback(type);
    window.setTimeout(() => setCopyFeedback(null), 2200);
  };

  // =========================================================================
  // VIEW 1: Room Detail
  // =========================================================================
  if (activeCode) {
    if (roomLoading) {
      return (
        <div className="flex min-h-[45vh] items-center justify-center rounded-2xl border border-line bg-surface/60">
          <span className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
            Chargement de la salle {activeCode}…
          </span>
        </div>
      );
    }

    if (roomNotFound || !meeting) {
      return (
        <div className="space-y-6">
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
              Aucune salle Sync-Rencontre ne correspond au code{' '}
              <span className="font-mono text-fg-strong">{activeCode}</span>. Vérifiez le lien
              partagé ou créez une nouvelle salle.
            </p>
          </div>
        </div>
      );
    }

    const bestSlotForRecap = meeting.validatedSlot
      ? {
          slot: meeting.validatedSlot,
          count: validatedSlotStats?.count ?? 0,
          isValidated: true,
        }
      : topSlots[0]
        ? {
            slot: {
              dayIndex: topSlots[0].dayIndex,
              startHour: topSlots[0].startHour,
              durationHours: topSlots[0].durationHours,
            },
            count: topSlots[0].availableCount,
            isValidated: false,
          }
        : { slot: null, count: 0, isValidated: false };

    return (
      <div className="space-y-8">
        {/* Top bar */}
        <div className="flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => selectRoom(null)}
              className="inline-flex items-center gap-1.5 font-mono text-xs text-fg-subtle transition-colors hover:text-fg-strong"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Toutes les salles Sync
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="hub-chip-solid font-mono">{meeting.code}</span>
              <span className="hub-chip">
                {meeting.type === 'week'
                  ? `Semaine du ${meeting.weekStart ?? '—'}`
                  : 'Semaine récurrente'}
              </span>
              <span className="hub-chip font-mono">Durée {meeting.durationHours}h</span>
              <span className="hub-chip inline-flex items-center gap-1 font-mono">
                <Users className="h-3 w-3" />
                {participants.length}
              </span>
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg-strong sm:text-4xl">
              {meeting.title}
            </h1>
            <p className="text-xs text-fg-subtle">
              Organisé par <span className="text-fg-muted">{meeting.creatorName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(getMeetingShareUrl(meeting.code), 'link')}
              className="hub-btn-secondary px-4 py-2 text-xs"
            >
              {copyFeedback === 'link' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copyFeedback === 'link' ? 'Lien copié' : 'Copier le lien'}
            </button>

            <button
              type="button"
              onClick={() =>
                copyText(
                  buildWhatsappRecap(
                    meeting,
                    bestSlotForRecap.slot,
                    bestSlotForRecap.count,
                    participants.length,
                    bestSlotForRecap.isValidated
                  ),
                  'whatsapp'
                )
              }
              className="hub-btn-primary px-4 py-2 text-xs"
            >
              {copyFeedback === 'whatsapp' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              {copyFeedback === 'whatsapp' ? 'Récap copié' : 'Copier le récap WhatsApp'}
            </button>

            {canManageRoom && (
              <button
                type="button"
                onClick={() => setConfirmDeleteRoom(true)}
                className="hub-btn-secondary px-3 py-2 text-xs"
                title="Supprimer la salle"
                aria-label="Supprimer la salle"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Pinned validated slot */}
        {meeting.validatedSlot && validatedSlotStats && (
          <div className="hub-card flex flex-col gap-4 border-fg/25 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="hub-chip-solid inline-flex items-center gap-1">
                  <CalendarCheck2 className="h-3 w-3" />
                  Créneau validé
                </span>
                <span className="font-mono text-xs text-fg-muted">
                  {validatedSlotStats.count} / {validatedSlotStats.total} disponibles ·{' '}
                  {validatedSlotStats.ratio} %
                </span>
              </div>
              <p className="font-display text-xl font-extrabold text-fg-strong">
                {formatDayHeader(
                  meeting.validatedSlot.dayIndex,
                  meeting.type,
                  meeting.weekStart,
                  false
                )}{' '}
                · {formatHourRange(meeting.validatedSlot.startHour, meeting.validatedSlot.durationHours)}
              </p>
              {validatedSlotStats.unavailableNames.length > 0 && (
                <p className="text-xs text-fg-subtle">
                  Indisponibles : {validatedSlotStats.unavailableNames.join(', ')}
                </p>
              )}
            </div>
            {canManageRoom && (
              <button
                type="button"
                onClick={() => handleValidateSlot(null)}
                className="hub-btn-secondary shrink-0 px-4 py-2 text-xs"
              >
                Retirer la validation
              </button>
            )}
          </div>
        )}

        {/* Top 3 common slots */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-fg-strong">
                Top 3 des créneaux communs
              </h2>
              <p className="text-xs text-fg-muted">
                Fenêtres continues de {meeting.durationHours}h calculées automatiquement en temps
                réel.
              </p>
            </div>
          </div>

          {topSlots.length === 0 ? (
            <div className="hub-card p-6 text-sm text-fg-muted">
              Aucune disponibilité enregistrée pour le moment. Renseignez vos jours libres
              ci-dessous pour lancer le calcul.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {topSlots.map((slot, idx) => {
                const isThisValidated =
                  meeting.validatedSlot?.dayIndex === slot.dayIndex &&
                  meeting.validatedSlot?.startHour === slot.startHour &&
                  meeting.validatedSlot?.durationHours === slot.durationHours;
                return (
                  <div
                    key={`${slot.dayIndex}-${slot.startHour}`}
                    className={`spotlight hub-card flex flex-col justify-between gap-4 p-5 ${
                      idx === 0 || isThisValidated ? 'border-fg/20' : ''
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={idx === 0 ? 'hub-chip-solid font-mono' : 'hub-chip font-mono'}>
                          #{idx + 1}
                        </span>
                        <span className="font-mono text-xs text-fg-muted tabular-nums">
                          {slot.availableCount} / {slot.totalParticipants} · {slot.ratio} %
                        </span>
                      </div>
                      <div>
                        <p className="font-display text-lg font-extrabold tracking-tight text-fg-strong">
                          {formatDayHeader(slot.dayIndex, meeting.type, meeting.weekStart, false)}
                        </p>
                        <p className="font-mono text-sm text-fg-muted">
                          {formatHourRange(slot.startHour, slot.durationHours)}
                        </p>
                      </div>
                      {slot.unavailableNames.length > 0 ? (
                        <p className="text-xs leading-relaxed text-fg-subtle">
                          Indisponibles : {slot.unavailableNames.join(', ')}
                        </p>
                      ) : (
                        <p className="text-xs text-fg-muted">Tout le monde est disponible.</p>
                      )}
                    </div>

                    {canManageRoom && (
                      <button
                        type="button"
                        onClick={() =>
                          handleValidateSlot(
                            isThisValidated
                              ? null
                              : {
                                  dayIndex: slot.dayIndex,
                                  startHour: slot.startHour,
                                  durationHours: slot.durationHours,
                                }
                          )
                        }
                        className={
                          isThisValidated
                            ? 'hub-btn-secondary w-full py-2 text-xs'
                            : 'hub-btn-primary w-full py-2 text-xs'
                        }
                      >
                        <CalendarCheck2 className="h-3.5 w-3.5" />
                        {isThisValidated ? 'Validé' : 'Valider ce créneau'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Availability Entry Form */}
        <section className="hub-card space-y-5 p-5 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-fg-strong">
                Mes disponibilités
              </h2>
              <p className="text-xs text-fg-muted">
                Cliquez ou glissez sur la grille pour marquer vos créneaux libres. Aucun compte
                requis pour répondre.
              </p>
            </div>
            <span className="hub-chip self-start font-mono sm:self-auto">
              {selectedSlots.size} h sélectionnée{selectedSlots.size > 1 ? 's' : ''}
            </span>
          </div>

          <form onSubmit={handleSaveParticipation} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                  Prénom / Pseudo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  placeholder="Ex. David"
                  className="hub-input"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                  Filière / Université / Club (optionnel)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={participantAffiliation}
                  onChange={(e) => setParticipantAffiliation(e.target.value)}
                  placeholder="Ex. GE2 — U-AUBEN / CGE"
                  className="hub-input"
                />
              </div>
            </div>

            {/* Minimal Action Bar + Micro-legend */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAiError(null);
                    setAiPanelOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-fg-strong px-4 py-2 text-xs font-medium text-ink transition-opacity hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Importer / Scanner
                </button>
                <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                  {selectedSlots.size} h libre{selectedSlots.size > 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex items-center gap-3 font-mono text-[10px] text-fg-subtle">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-4 rounded border border-black/[0.08] bg-black/[0.03] dark:border-white/[0.07] dark:bg-white/[0.03]" />
                  Indisponible
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-3 w-4 items-center justify-center rounded border border-black/40 bg-black/[0.16] dark:border-white/45 dark:bg-white/[0.20]">
                    <span className="h-1 w-1 rounded-full bg-fg-strong/75" />
                  </span>
                  Libre
                </span>
              </div>
            </div>

            {/* Post-scan discreet collapsible summary banner */}
            {aiDetectedSlots && aiDetectedSlots.length > 0 && (
              <div className="space-y-2 rounded-xl border border-line bg-surface-deep/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-fg-strong">
                    {aiDetectedSlots.length} créneau{aiDetectedSlots.length > 1 ? 'x' : ''} de
                    cours détecté{aiDetectedSlots.length > 1 ? 's' : ''} — vérifiez les cases sur
                    la grille avant d’enregistrer.
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={restrictToDaytime}
                      className="hub-chip cursor-pointer transition-colors hover:border-line-strong hover:text-fg-strong"
                    >
                      Limiter à 08h–20h
                    </button>
                    <button
                      type="button"
                      onClick={resetAiScanner}
                      className="rounded-full p-1 text-fg-subtle transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                      aria-label="Masquer le résumé IA"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <details className="group rounded-lg border border-line bg-surface/50">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-1.5 text-xs text-fg-muted">
                    <span>Voir les {aiDetectedSlots.length} cours détectés</span>
                    <ChevronDown className="h-3.5 w-3.5 text-fg-subtle transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="max-h-44 space-y-1 overflow-y-auto border-t border-line px-3 py-2 text-xs">
                    {aiDetectedSlots.map((slot, idx) => (
                      <li
                        key={`${slot.dayIndex}-${slot.startHour}-${idx}`}
                        className="flex items-center justify-between gap-2 text-fg-muted"
                      >
                        <span className="truncate">{slot.label}</span>
                        <span className="shrink-0 font-mono text-[10px] text-fg-subtle tabular-nums">
                          {SYNC_DAYS_SHORT[slot.dayIndex]}{' '}
                          {String(slot.startHour).padStart(2, '0')}h–
                          {String(slot.endHour).padStart(2, '0')}h
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            )}

            {/* Interactive Grid (Mon-Sun x 07h-22h) — Softened Monochrome */}
            <div className="overflow-x-auto rounded-xl border border-line bg-surface-deep/60 p-3 select-none">
              <div className="min-w-[540px]">
                {/* Day Headers */}
                <div className="mb-1.5 grid grid-cols-[3.2rem_repeat(7,minmax(0,1fr))] gap-1">
                  <div />
                  {SYNC_DAYS_SHORT.map((_, d) => (
                    <div
                      key={d}
                      className="truncate text-center font-mono text-[10px] font-medium uppercase tracking-wider text-fg-subtle"
                    >
                      {formatDayHeader(d, meeting.type, meeting.weekStart, true)}
                    </div>
                  ))}
                </div>

                {/* Hour Rows */}
                <div className="space-y-1">
                  {SYNC_HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="grid grid-cols-[3.2rem_repeat(7,minmax(0,1fr))] items-center gap-1"
                    >
                      <span className="pr-1 text-right font-mono text-[10px] text-fg-subtle tabular-nums">
                        {String(hour).padStart(2, '0')}h
                      </span>
                      {SYNC_DAYS.map((dayName, d) => {
                        const active = selectedSlots.has(getSlotKey(d, hour));
                        return (
                          <button
                            key={d}
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              handlePointerDownCell(d, hour);
                            }}
                            onPointerEnter={() => handlePointerEnterCell(d, hour)}
                            aria-label={`${dayName} ${hour}h–${hour + 1}h ${active ? 'libre' : 'indisponible'}`}
                            aria-pressed={active}
                            className={`flex h-6 touch-none items-center justify-center rounded-lg border transition-colors duration-100 ${
                              active
                                ? 'border-black/40 bg-black/[0.16] hover:bg-black/[0.22] dark:border-white/45 dark:bg-white/[0.20] dark:hover:bg-white/[0.28]'
                                : 'border-black/[0.08] bg-black/[0.03] hover:bg-black/[0.07] dark:border-white/[0.07] dark:bg-white/[0.03] dark:hover:bg-white/[0.08]'
                            }`}
                          >
                            {active && (
                              <span className="h-1 w-1 rounded-full bg-fg-strong/70" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {saveError && (
              <p className="rounded-xl border border-line-strong bg-fg/[0.05] px-4 py-2.5 text-xs text-fg-strong">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p className="rounded-xl border border-line bg-fg/[0.04] px-4 py-2.5 text-xs text-fg-muted">
                {saveMessage}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-[11px] text-fg-subtle">
                {user
                  ? 'Enregistré avec votre compte.'
                  : 'Mode invité : modifiable depuis ce navigateur.'}
              </p>
              <button type="submit" disabled={saving} className="hub-btn-primary px-6 py-2.5 text-sm">
                <Check className="h-4 w-4" />
                {saving ? 'Enregistrement…' : 'Enregistrer mes disponibilités'}
              </button>
            </div>
          </form>
        </section>

        {/* Monochrome Heatmap + Inspector */}
        <section className="hub-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-fg-strong">
                Carte de disponibilité commune
              </h2>
              <p className="text-xs text-fg-muted">
                Plus une case est intense, plus le nombre de participants libres est élevé. Cliquez
                ou survolez une case pour le détail.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-fg-subtle">
              <span>0</span>
              <span className="h-3 w-4 rounded-sm border border-line bg-fg/[0.04]" />
              <span className="h-3 w-4 rounded-sm" style={getHeatmapCellStyle(1, 3)} />
              <span className="h-3 w-4 rounded-sm" style={getHeatmapCellStyle(2, 3)} />
              <span className="h-3 w-4 rounded-sm" style={getHeatmapCellStyle(3, 3)} />
              <span>{participants.length}</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface-deep/60 p-3">
            <div className="min-w-[540px]">
              <div className="mb-1.5 grid grid-cols-[3.2rem_repeat(7,minmax(0,1fr))] gap-1">
                <div />
                {SYNC_DAYS_SHORT.map((_, d) => (
                  <div
                    key={d}
                    className="truncate text-center font-mono text-[10px] font-medium uppercase tracking-wider text-fg-subtle"
                  >
                    {formatDayHeader(d, meeting.type, meeting.weekStart, true)}
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                {SYNC_HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="grid grid-cols-[3.2rem_repeat(7,minmax(0,1fr))] items-center gap-1"
                  >
                    <span className="pr-1 text-right font-mono text-[10px] text-fg-subtle tabular-nums">
                      {String(hour).padStart(2, '0')}h
                    </span>
                    {SYNC_DAYS.map((dayName, d) => {
                      const count = heatmapCounts.get(getSlotKey(d, hour)) ?? 0;
                      const isInspected =
                        inspectedCell?.dayIndex === d && inspectedCell?.hour === hour;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setInspectedCell({ dayIndex: d, hour })}
                          onMouseEnter={() => setInspectedCell({ dayIndex: d, hour })}
                          title={`${dayName} ${hour}h–${hour + 1}h : ${count}/${participants.length} disponibles`}
                          style={getHeatmapCellStyle(count, participants.length)}
                          className={`flex h-6 items-center justify-center rounded-md border font-mono text-[10px] tabular-nums transition-transform duration-100 ${
                            count === 0 ? 'bg-fg/[0.04]' : ''
                          } ${
                            isInspected
                              ? 'scale-[1.04] border-fg-strong ring-1 ring-fg-strong'
                              : 'border-line'
                          }`}
                        >
                          {count > 0 && participants.length > 0 && (
                            <span
                              className={
                                count / participants.length >= 0.55
                                  ? 'text-ink'
                                  : 'text-fg-strong'
                              }
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {inspectedDetails && (
            <div className="rounded-xl border border-line bg-surface-deep p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono font-medium text-fg-strong">
                  {inspectedDetails.dayLabel} · {inspectedDetails.hourLabel}
                </p>
                <span className="font-mono text-fg-subtle">
                  {inspectedDetails.availableNames.length} / {participants.length} disponibles
                </span>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <p className="text-fg-muted">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    Libres :{' '}
                  </span>
                  {inspectedDetails.availableNames.length > 0
                    ? inspectedDetails.availableNames.join(', ')
                    : '—'}
                </p>
                <p className="text-fg-subtle">
                  <span className="font-mono text-[10px] uppercase tracking-wider">
                    Indisponibles :{' '}
                  </span>
                  {inspectedDetails.unavailableNames.length > 0
                    ? inspectedDetails.unavailableNames.join(', ')
                    : '—'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Participants List */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-fg-strong">
            Participants ({participants.length})
          </h2>
          {participants.length === 0 ? (
            <div className="hub-card p-6 text-sm text-fg-muted">
              Aucun participant enregistré pour l’instant.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {participants.map((p) => {
                const canDeleteParticipant = Boolean(
                  canManageRoom || (user && p.id === user.uid)
                );
                return (
                  <div
                    key={p.id}
                    className="hub-card flex items-start justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold text-fg-strong">
                        {p.name}
                        {p.id === currentParticipantId && (
                          <span className="ml-2 font-mono text-[10px] text-fg-subtle">(vous)</span>
                        )}
                      </p>
                      {p.affiliation && (
                        <p className="truncate text-xs text-fg-muted">{p.affiliation}</p>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <span className="hub-chip">{MODE_LABELS[p.mode] ?? 'Manuel'}</span>
                        <span className="font-mono text-[10px] text-fg-subtle">
                          {p.freeSlots?.length ?? 0} h libres
                        </span>
                      </div>
                    </div>
                    {canDeleteParticipant && (
                      <button
                        type="button"
                        onClick={() => handleDeleteParticipant(p.id)}
                        className="rounded-full p-1.5 text-fg-subtle transition-colors hover:bg-fg/[0.08] hover:text-fg-strong"
                        title="Supprimer ce participant"
                        aria-label={`Supprimer ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* NotebookLM-inspired Floating Import / Scanner Modal */}
        {aiPanelOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget && !aiScanning) setAiPanelOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Importer votre emploi du temps ou vos disponibilités"
              onPaste={handlePasteSchedule}
              tabIndex={-1}
              className="relative w-full max-w-[680px] rounded-[24px] border border-black/10 bg-[#FBF9F5] p-6 shadow-2xl outline-none animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-8"
            >
              <button
                type="button"
                onClick={() => setAiPanelOpen(false)}
                disabled={aiScanning}
                className="absolute right-4 top-4 rounded-full p-2 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong disabled:opacity-40 dark:hover:bg-white/[0.08]"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="space-y-6">
                {/* 1. Centered Title & Subtitle */}
                <div className="mx-auto max-w-md space-y-1.5 pt-1 text-center">
                  <h3 className="font-display text-xl font-medium tracking-tight text-fg-strong sm:text-2xl">
                    Importez votre emploi du temps ou vos dispos
                  </h3>
                  <p className="text-xs leading-relaxed text-fg-muted sm:text-sm">
                    Choisissez un raccourci rapide ou déposez une capture pour pré-remplir
                    automatiquement la grille.
                  </p>
                </div>

                {/* 2. Centered Pill Buttons Group */}
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAiError(null);
                      aiFileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-fg-strong bg-fg-strong px-4 py-2 text-xs font-medium text-ink transition-opacity hover:opacity-90"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    Scanner (IA)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleImportAcademic();
                      setAiPanelOpen(false);
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-strong transition-colors hover:bg-black/[0.09] dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Planning Académique
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      applyShortcut('evenings');
                      setAiPanelOpen(false);
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-strong transition-colors hover:bg-black/[0.09] dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                  >
                    Soirées (18h–21h)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      applyShortcut('weekend');
                      setAiPanelOpen(false);
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-strong transition-colors hover:bg-black/[0.09] dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                  >
                    Week-end (09h–18h)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      applyShortcut('clear');
                      resetAiScanner();
                      setAiPanelOpen(false);
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                  >
                    Tout effacer
                  </button>
                </div>

                {/* Hidden file input */}
                <input
                  ref={aiFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processScheduleFile(file);
                    e.target.value = '';
                  }}
                />

                {/* 3. Large Centered Dashed Dropzone */}
                {!aiPreviewUrl ? (
                  <button
                    type="button"
                    disabled={aiScanning}
                    onClick={() => aiFileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setAiDragging(true);
                    }}
                    onDragLeave={() => setAiDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setAiDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void processScheduleFile(file);
                    }}
                    className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center transition-colors sm:p-10 ${
                      aiDragging
                        ? 'border-fg-strong bg-black/[0.05] dark:bg-white/[0.06]'
                        : 'border-black/15 bg-black/[0.02] hover:border-black/30 hover:bg-black/[0.04] dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-white/30 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <Upload className="h-6 w-6 text-fg-muted" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-fg-strong">
                        Glissez-déposez votre capture d’emploi du temps ou cliquez pour importer
                      </p>
                      <p className="font-mono text-[11px] text-fg-subtle">
                        PNG, JPEG, WebP · Compression auto 1400 px · Ctrl+V pris en charge
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="space-y-4 rounded-2xl border border-dashed border-black/15 bg-black/[0.02] p-5 text-center dark:border-white/15 dark:bg-white/[0.02]">
                    <div className="mx-auto aspect-video max-w-sm overflow-hidden rounded-xl border border-line bg-surface-deep">
                      <img
                        src={aiPreviewUrl}
                        alt="Aperçu de l'emploi du temps"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    {aiScanning ? (
                      <div className="inline-flex items-center gap-2 text-sm text-fg-strong">
                        <Loader2 className="h-4 w-4 animate-spin text-fg-muted" />
                        <span>Analyse de l’emploi du temps…</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => aiFileInputRef.current?.click()}
                          className="hub-btn-secondary px-4 py-2 text-xs"
                        >
                          Changer l’image
                        </button>
                        <button
                          type="button"
                          onClick={resetAiScanner}
                          className="inline-flex items-center rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs text-fg-muted transition-colors hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {aiError && (
                  <p className="rounded-xl border border-line-strong bg-fg/[0.05] px-4 py-2.5 text-center text-xs text-fg-strong">
                    {aiError}
                  </p>
                )}

                {aiNotes && !aiError && (
                  <p className="text-center text-xs text-fg-muted">{aiNotes}</p>
                )}

                {/* 4. Discreet centered privacy note */}
                <p className="text-center font-mono text-[10px] text-fg-subtle">
                  Pensez à recadrer ou masquer votre nom / matricule avant l’envoi.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Delete room confirmation modal */}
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
    );
  }

  // =========================================================================
  // VIEW 2: Sync Home (Join / Create / My Rooms)
  // =========================================================================
  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <span className="hub-chip font-mono">Sync-Rencontre · V1</span>
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-fg-strong sm:text-5xl">
            Trouver une date commune.
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
            Organisez facilement vos rencontres inter-filières, inter-universités ou club sans
            compte requis pour les invités. Partagez un lien direct sur WhatsApp et laissez la
            plateforme calculer les meilleurs créneaux communs.
          </p>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="hub-btn-primary shrink-0 px-5 py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            Créer une salle
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="hub-btn-secondary shrink-0 px-5 py-2.5 text-sm"
          >
            <Lock className="h-4 w-4" />
            Se connecter pour créer
          </button>
        )}
      </div>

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
            <button
              type="submit"
              disabled={joinLoading}
              className="hub-btn-primary px-5 py-2.5 text-sm"
            >
              <Link2 className="h-4 w-4" />
              {joinLoading ? 'Recherche…' : 'Rejoindre'}
            </button>
          </form>
          {joinError && (
            <p className="text-xs text-fg-muted">{joinError}</p>
          )}
        </div>
      </section>

      {/* My Rooms / Admin Rooms */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-fg-strong">
            {isAdmin ? 'Toutes les salles Sync' : 'Mes salles créées'}
          </h2>
          {user && (
            <span className="hub-chip font-mono">{myRooms.length}</span>
          )}
        </div>

        {!user ? (
          <div className="hub-card flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <p className="text-sm text-fg-muted">
              Connectez-vous pour créer vos propres salles de rencontre et retrouver celles que
              vous gérez.
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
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
                onClick={() => selectRoom(room.code)}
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
                  <span className="hub-chip inline-flex items-center gap-1">
                    <CalendarCheck2 className="h-3 w-3" />
                    Validé :{' '}
                    {formatDayHeader(
                      room.validatedSlot.dayIndex,
                      room.type,
                      room.weekStart,
                      true
                    )}{' '}
                    {formatHourRange(
                      room.validatedSlot.startHour,
                      room.validatedSlot.durationHours
                    )}
                  </span>
                ) : (
                  <span className="hub-chip">En cours de vote</span>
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
        title="Créer une salle Sync-Rencontre"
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
            <p className="rounded-xl border border-line-strong bg-fg/[0.05] px-3 py-2 text-xs text-fg-strong">
              {createError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="hub-btn-secondary"
            >
              Annuler
            </button>
            <button type="submit" disabled={creating} className="hub-btn-primary">
              <Plus className="h-4 w-4" />
              {creating ? 'Création…' : 'Créer la salle'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
