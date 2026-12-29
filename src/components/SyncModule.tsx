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

const CALENDAR_ROW_HEIGHT = 28; // compact Google Agenda row height (15h = 420px)
const CALENDAR_DAYS_LOWER = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;

interface MergedBlock {
  startHour: number;
  endHour: number; // exclusive
  count: number;
  kind: 'mine' | 'partial' | 'best' | 'validated';
}

function getDayNumberLabel(
  dayIndex: number,
  type: MeetingType,
  weekStart?: string
): string {
  if (type !== 'week' || !weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return `${dayIndex + 1}`;
  }
  const [y, m, d] = weekStart.split('-').map(Number);
  const date = new Date(y, m - 1, d + dayIndex);
  return String(date.getDate());
}

function isSlotInValidated(
  validated: Meeting['validatedSlot'],
  dayIndex: number,
  hour: number
): boolean {
  if (!validated) return false;
  return (
    validated.dayIndex === dayIndex &&
    hour >= validated.startHour &&
    hour < validated.startHour + validated.durationHours
  );
}

function mergePersonalDayRuns(dayIndex: number, selectedSlots: Set<string>): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let runStart: number | null = null;
  for (const h of SYNC_HOURS) {
    const active = selectedSlots.has(getSlotKey(dayIndex, h));
    if (active && runStart === null) {
      runStart = h;
    } else if (!active && runStart !== null) {
      blocks.push({ startHour: runStart, endHour: h, count: 1, kind: 'mine' });
      runStart = null;
    }
  }
  if (runStart !== null) {
    blocks.push({ startHour: runStart, endHour: SYNC_END_HOUR, count: 1, kind: 'mine' });
  }
  return blocks;
}

function mergeCommonDayRuns(
  dayIndex: number,
  heatmapCounts: Map<string, number>,
  maxCount: number,
  validatedSlot: Meeting['validatedSlot']
): MergedBlock[] {
  const blocks: MergedBlock[] = [];
  let current: MergedBlock | null = null;

  for (const h of SYNC_HOURS) {
    const count = heatmapCounts.get(getSlotKey(dayIndex, h)) ?? 0;
    const isVal = isSlotInValidated(validatedSlot, dayIndex, h);
    if (count === 0 && !isVal) {
      if (current) {
        blocks.push(current);
        current = null;
      }
      continue;
    }
    const kind: MergedBlock['kind'] = isVal
      ? 'validated'
      : maxCount > 0 && count === maxCount
        ? 'best'
        : 'partial';

    if (current && current.kind === kind && current.count === count && current.endHour === h) {
      current.endHour = h + 1;
    } else {
      if (current) blocks.push(current);
      current = { startHour: h, endHour: h + 1, count, kind };
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function formatCompactHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}h`;
}

function formatAgendaHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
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

  // Google Agenda views: side-by-side on desktop (xl+), tabbed on mobile/tablet
  const [commonView, setCommonView] = useState<'week' | 'planning'>('week');
  const [mobilePane, setMobilePane] = useState<'mine' | 'common'>('mine');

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

    const maxCommonCount = Math.max(0, ...Array.from(heatmapCounts.values()));
    const planningByDay = Array.from({ length: 7 }, (_, d) => ({
      dayIndex: d,
      blocks: mergeCommonDayRuns(d, heatmapCounts, maxCommonCount, meeting.validatedSlot),
    })).filter((g) => g.blocks.length > 0);

    return (
      <div className="space-y-4 xl:mx-[calc(50%-min(48vw,700px))] xl:w-[min(96vw,1400px)]">
        {/* Compact Room Header */}
        <div className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-center lg:justify-between">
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
                {meeting.type === 'week'
                  ? `Sem. ${meeting.weekStart ?? '—'}`
                  : 'Récurrent'}
              </span>
              <span className="hub-chip font-mono">{meeting.durationHours}h</span>
              <span className="hub-chip inline-flex items-center gap-1 font-mono">
                <Users className="h-3 w-3" />
                {participants.length}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="font-display truncate text-2xl font-extrabold tracking-tight text-fg-strong sm:text-[28px]">
                {meeting.title}
              </h1>
              <p className="text-xs text-fg-subtle">
                par <span className="text-fg-muted">{meeting.creatorName}</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAiError(null);
                setAiPanelOpen(true);
              }}
              className="hub-btn-orange px-3.5 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Importer / Scanner
            </button>

            <button
              type="button"
              onClick={() => copyText(getMeetingShareUrl(meeting.code), 'link')}
              className="hub-btn-secondary px-3.5 py-2 text-xs"
            >
              {copyFeedback === 'link' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copyFeedback === 'link' ? 'Copié' : 'Lien'}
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
              className="hub-btn-secondary px-3.5 py-2 text-xs"
            >
              {copyFeedback === 'whatsapp' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              {copyFeedback === 'whatsapp' ? 'Récap copié' : 'WhatsApp'}
            </button>

            {canManageRoom && (
              <button
                type="button"
                onClick={() => setConfirmDeleteRoom(true)}
                className="hub-btn-secondary px-2.5 py-2 text-xs"
                title="Supprimer la salle"
                aria-label="Supprimer la salle"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Pinned Validated Slot */}
        {meeting.validatedSlot && validatedSlotStats && (
          <div className="hub-card flex flex-wrap items-center justify-between gap-3 border-brand-orange px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="hub-chip-orange inline-flex items-center gap-1">
                <CalendarCheck2 className="h-3 w-3" />
                Validé
              </span>
              <p className="font-display text-sm font-bold text-fg-strong sm:text-base">
                {formatDayHeader(
                  meeting.validatedSlot.dayIndex,
                  meeting.type,
                  meeting.weekStart,
                  false
                )}{' '}
                ·{' '}
                {formatHourRange(
                  meeting.validatedSlot.startHour,
                  meeting.validatedSlot.durationHours
                )}
              </p>
              <span className="font-mono text-xs text-fg-muted tabular-nums">
                {validatedSlotStats.count}/{validatedSlotStats.total} ({validatedSlotStats.ratio} %)
              </span>
            </div>
            {canManageRoom && (
              <button
                type="button"
                onClick={() => handleValidateSlot(null)}
                className="hub-btn-secondary shrink-0 px-3 py-1.5 text-[11px]"
              >
                Retirer
              </button>
            )}
          </div>
        )}

        {/* Compact Top 3 Slots Strip */}
        {topSlots.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {topSlots.map((slot, idx) => {
              const isThisValidated =
                meeting.validatedSlot?.dayIndex === slot.dayIndex &&
                meeting.validatedSlot?.startHour === slot.startHour &&
                meeting.validatedSlot?.durationHours === slot.durationHours;
              return (
                <div
                  key={`${slot.dayIndex}-${slot.startHour}`}
                  className={`hub-card flex items-center justify-between gap-3 p-3.5 ${
                    isThisValidated ? 'border-brand-orange' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          isThisValidated || idx === 0
                            ? 'hub-chip-orange font-mono'
                            : 'hub-chip font-mono'
                        }
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                        {slot.availableCount}/{slot.totalParticipants} · {slot.ratio}%
                      </span>
                    </div>
                    <p className="truncate text-sm font-semibold text-fg-strong">
                      {formatDayHeader(slot.dayIndex, meeting.type, meeting.weekStart, true)}{' '}
                      <span className="font-mono text-xs font-normal text-fg-muted">
                        {formatHourRange(slot.startHour, slot.durationHours)}
                      </span>
                    </p>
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
                          ? 'hub-btn-orange shrink-0 px-3 py-1.5 text-[11px]'
                          : 'hub-btn-blue shrink-0 px-3 py-1.5 text-[11px]'
                      }
                    >
                      {isThisValidated ? 'Validé' : 'Valider'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Mobile / Tablet Pane Switcher (< xl) */}
        <div className="flex rounded-full border border-line bg-surface p-1 xl:hidden">
          <button
            type="button"
            onClick={() => setMobilePane('mine')}
            className={`flex-1 rounded-full py-2 text-xs font-medium transition-colors ${
              mobilePane === 'mine'
                ? 'bg-brand-blue text-white'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Mes dispos ({selectedSlots.size}h)
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('common')}
            className={`flex-1 rounded-full py-2 text-xs font-medium transition-colors ${
              mobilePane === 'common'
                ? 'bg-brand-blue text-white'
                : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            Commun ({participants.length})
          </button>
        </div>

        {/* Main Side-by-Side Workspace (Google Agenda Style) */}
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {/* LEFT COLUMN: Mes disponibilités */}
          <section
            className={`hub-card min-w-0 space-y-3 p-4 ${
              mobilePane === 'mine' ? 'block' : 'hidden xl:block'
            }`}
          >
            <form onSubmit={handleSaveParticipation} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-base font-bold text-fg-strong">
                    Mes disponibilités
                  </h2>
                  <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                    {selectedSlots.size} h libres
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAiError(null);
                    setAiPanelOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-deep px-2.5 py-1 text-[11px] font-medium text-fg transition-colors hover:border-line-strong hover:text-fg-strong"
                >
                  <Plus className="h-3 w-3" />
                  Importer
                </button>
              </div>

              {/* Compact Identity Row */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  placeholder="Prénom / Pseudo *"
                  className="hub-input py-2 text-xs"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={participantAffiliation}
                  onChange={(e) => setParticipantAffiliation(e.target.value)}
                  placeholder="Filière / Club (optionnel)"
                  className="hub-input py-2 text-xs"
                />
              </div>

              {/* Post-scan discreet collapsible summary banner */}
              {aiDetectedSlots && aiDetectedSlots.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-line bg-surface-deep/70 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-fg-strong">
                      {aiDetectedSlots.length} cours détectés — ajustez si besoin.
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={restrictToDaytime}
                        className="hub-chip cursor-pointer text-[9px] hover:border-line-strong hover:text-fg-strong"
                      >
                        08h–20h
                      </button>
                      <button
                        type="button"
                        onClick={resetAiScanner}
                        className="rounded-full p-0.5 text-fg-subtle hover:text-fg-strong"
                        aria-label="Masquer le résumé IA"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-1 text-[10px] text-fg-muted">
                      <span>Détail des cours</span>
                      <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                    </summary>
                    <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto border-t border-line pt-1.5 text-[11px]">
                      {aiDetectedSlots.map((slot, idx) => (
                        <li
                          key={`${slot.dayIndex}-${slot.startHour}-${idx}`}
                          className="flex items-center justify-between gap-2 text-fg-muted"
                        >
                          <span className="truncate">{slot.label}</span>
                          <span className="shrink-0 font-mono text-[10px] text-fg-subtle tabular-nums">
                            {CALENDAR_DAYS_LOWER[slot.dayIndex]} {formatCompactHour(slot.startHour)}–
                            {formatCompactHour(slot.endHour)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}

              {/* Google Agenda Interactive Week Grid (Merged Blocks) */}
              <div className="overflow-x-auto rounded-xl border border-black/[0.07] bg-white select-none dark:border-white/[0.06] dark:bg-[#101012]">
                <div className="min-w-[330px]">
                  {/* Column Header (2 lines: day short + number) */}
                  <div
                    className="grid border-b border-black/[0.07] dark:border-white/[0.06]"
                    style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
                  >
                    <div />
                    {CALENDAR_DAYS_LOWER.map((dayShort, d) => (
                      <div
                        key={d}
                        className="flex flex-col items-center justify-center border-l border-black/[0.07] py-1.5 dark:border-white/[0.06]"
                      >
                        <span className="text-[11px] leading-none text-[#52525B]/75 dark:text-[#A1A1AA]/70">
                          {dayShort}
                        </span>
                        <span className="mt-1 text-base font-medium leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                          {getDayNumberLabel(d, meeting.type, meeting.weekStart)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Body: Time Gutter + 7 Continuous Day Columns */}
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
                  >
                    {/* Time Gutter (aligned to horizontal top lines) */}
                    <div
                      className="relative"
                      style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
                    >
                      {SYNC_HOURS.map((hour, i) => (
                        <span
                          key={hour}
                          className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/65 tabular-nums dark:text-[#A1A1AA]/55"
                          style={{
                            top: i === 0 ? 2 : i * CALENDAR_ROW_HEIGHT - 5,
                          }}
                        >
                          {formatAgendaHour(hour)}
                        </span>
                      ))}
                      <span
                        className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/55 tabular-nums dark:text-[#A1A1AA]/45"
                        style={{ top: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT - 10 }}
                      >
                        {formatAgendaHour(SYNC_END_HOUR)}
                      </span>
                    </div>

                    {/* 7 Day Columns */}
                    {SYNC_DAYS.map((dayName, d) => {
                      const runs = mergePersonalDayRuns(d, selectedSlots);
                      return (
                        <div
                          key={d}
                          className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                          style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
                        >
                          {/* Interactive 1h cells (underlying hit layer) */}
                          {SYNC_HOURS.map((hour, i) => {
                            const active = selectedSlots.has(getSlotKey(d, hour));
                            return (
                              <button
                                key={hour}
                                type="button"
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  handlePointerDownCell(d, hour);
                                }}
                                onPointerEnter={() => handlePointerEnterCell(d, hour)}
                                aria-label={`${dayName} ${hour}h–${hour + 1}h ${active ? 'libre' : 'indisponible'}`}
                                aria-pressed={active}
                                style={{
                                  top: i * CALENDAR_ROW_HEIGHT,
                                  height: CALENDAR_ROW_HEIGHT,
                                }}
                                className="absolute inset-x-0 touch-none border-b border-black/[0.06] bg-transparent transition-colors hover:bg-black/[0.03] dark:border-white/[0.05] dark:hover:bg-white/[0.04]"
                              />
                            );
                          })}

                          {/* Merged Continuous Visual Blocks */}
                          {runs.map((block) => {
                            const top = (block.startHour - SYNC_START_HOUR) * CALENDAR_ROW_HEIGHT + 1;
                            const height = (block.endHour - block.startHour) * CALENDAR_ROW_HEIGHT - 2;
                            const dur = block.endHour - block.startHour;
                            return (
                              <div
                                key={`${block.startHour}-${block.endHour}`}
                                style={{ top, height }}
                                className="pointer-events-none absolute inset-x-[2px] flex items-start overflow-hidden rounded-md bg-brand-blue px-1.5 py-1 text-[10px] font-medium leading-none text-white/95"
                              >
                                {dur >= 2 && (
                                  <span className="truncate font-mono tabular-nums">
                                    {formatCompactHour(block.startHour)}–{formatCompactHour(block.endHour)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {saveError && (
                <p className="rounded-lg border border-line-strong bg-fg/[0.05] px-3 py-2 text-xs text-fg-strong">
                  {saveError}
                </p>
              )}
              {saveMessage && (
                <p className="rounded-lg border border-line bg-fg/[0.04] px-3 py-2 text-xs text-fg-muted">
                  {saveMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <p className="font-mono text-[10px] text-fg-subtle">
                  {user ? 'Compte connecté' : 'Mode invité (ce navigateur)'} · Cliquez ou glissez
                </p>
                <button type="submit" disabled={saving} className="hub-btn-blue px-5 py-2 text-xs">
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </section>

          {/* RIGHT COLUMN: Disponibilités communes (Semaine | Planning) */}
          <section
            className={`hub-card min-w-0 space-y-3 p-4 ${
              mobilePane === 'common' ? 'block' : 'hidden xl:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-base font-bold text-fg-strong">
                  Disponibilités communes
                </h2>
                <div className="inline-flex rounded-full border border-line bg-surface-deep p-0.5">
                  <button
                    type="button"
                    onClick={() => setCommonView('week')}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      commonView === 'week'
                        ? 'bg-fg-strong text-ink'
                        : 'text-fg-muted hover:text-fg-strong'
                    }`}
                  >
                    Semaine
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommonView('planning')}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      commonView === 'planning'
                        ? 'bg-fg-strong text-ink'
                        : 'text-fg-muted hover:text-fg-strong'
                    }`}
                  >
                    Planning
                  </button>
                </div>
              </div>

              {/* Minimal 3-dot legend */}
              <div className="flex shrink-0 items-center gap-2.5 font-mono text-[10px] text-fg-subtle">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-[#E7E3DC] dark:bg-[#242428]" />
                  Partiel
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-brand-blue" />
                  Meilleur
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-brand-orange" />
                  Validé
                </span>
              </div>
            </div>

            {commonView === 'week' ? (
              <div className="overflow-x-auto rounded-xl border border-black/[0.07] bg-white dark:border-white/[0.06] dark:bg-[#101012]">
                <div className="min-w-[330px]">
                  {/* Header */}
                  <div
                    className="grid border-b border-black/[0.07] dark:border-white/[0.06]"
                    style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
                  >
                    <div />
                    {CALENDAR_DAYS_LOWER.map((dayShort, d) => (
                      <div
                        key={d}
                        className="flex flex-col items-center justify-center border-l border-black/[0.07] py-1.5 dark:border-white/[0.06]"
                      >
                        <span className="text-[11px] leading-none text-[#52525B]/75 dark:text-[#A1A1AA]/70">
                          {dayShort}
                        </span>
                        <span className="mt-1 text-base font-medium leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                          {getDayNumberLabel(d, meeting.type, meeting.weekStart)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Body */}
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))' }}
                  >
                    <div
                      className="relative"
                      style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
                    >
                      {SYNC_HOURS.map((hour, i) => (
                        <span
                          key={hour}
                          className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/65 tabular-nums dark:text-[#A1A1AA]/55"
                          style={{
                            top: i === 0 ? 2 : i * CALENDAR_ROW_HEIGHT - 5,
                          }}
                        >
                          {formatAgendaHour(hour)}
                        </span>
                      ))}
                      <span
                        className="absolute right-1.5 font-mono text-[10px] leading-none text-[#52525B]/55 tabular-nums dark:text-[#A1A1AA]/45"
                        style={{ top: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT - 10 }}
                      >
                        {formatAgendaHour(SYNC_END_HOUR)}
                      </span>
                    </div>

                    {SYNC_DAYS.map((dayName, d) => {
                      const runs = mergeCommonDayRuns(
                        d,
                        heatmapCounts,
                        maxCommonCount,
                        meeting.validatedSlot
                      );
                      return (
                        <div
                          key={d}
                          className="relative border-l border-black/[0.07] dark:border-white/[0.06]"
                          style={{ height: SYNC_HOURS.length * CALENDAR_ROW_HEIGHT }}
                        >
                          {/* Subtle background lines + hit targets */}
                          {SYNC_HOURS.map((hour, i) => (
                            <button
                              key={hour}
                              type="button"
                              onClick={() => setInspectedCell({ dayIndex: d, hour })}
                              onMouseEnter={() => setInspectedCell({ dayIndex: d, hour })}
                              aria-label={`${dayName} ${hour}h–${hour + 1}h`}
                              style={{
                                top: i * CALENDAR_ROW_HEIGHT,
                                height: CALENDAR_ROW_HEIGHT,
                              }}
                              className="absolute inset-x-0 border-b border-black/[0.06] bg-transparent dark:border-white/[0.05]"
                            />
                          ))}

                          {/* Merged Common Availability Blocks */}
                          {runs.map((block) => {
                            const top = (block.startHour - SYNC_START_HOUR) * CALENDAR_ROW_HEIGHT + 1;
                            const height = (block.endHour - block.startHour) * CALENDAR_ROW_HEIGHT - 2;
                            const isSelected =
                              inspectedCell?.dayIndex === d &&
                              inspectedCell.hour >= block.startHour &&
                              inspectedCell.hour < block.endHour;
                            const blockClass =
                              block.kind === 'validated'
                                ? 'bg-brand-orange text-white font-semibold'
                                : block.kind === 'best'
                                  ? 'bg-brand-blue text-white font-semibold'
                                  : 'bg-[#E7E3DC] text-[#27272A] dark:bg-[#242428] dark:text-[#E4E4E7]';
                            return (
                              <button
                                key={`${block.startHour}-${block.endHour}-${block.kind}`}
                                type="button"
                                onClick={() =>
                                  setInspectedCell({ dayIndex: d, hour: block.startHour })
                                }
                                onMouseEnter={() =>
                                  setInspectedCell({ dayIndex: d, hour: block.startHour })
                                }
                                title={`${dayName} ${formatCompactHour(block.startHour)}–${formatCompactHour(block.endHour)} : ${block.count}/${participants.length} disponibles`}
                                style={{ top, height }}
                                className={`absolute inset-x-[2px] flex flex-col items-start justify-start overflow-hidden rounded-md px-1.5 py-1 text-left transition-opacity ${blockClass} ${
                                  isSelected ? 'ring-1 ring-fg-strong/70' : 'hover:opacity-95'
                                }`}
                              >
                                <span className="font-mono text-[10px] leading-none tabular-nums">
                                  {block.count}/{participants.length}
                                </span>
                                {block.endHour - block.startHour >= 2 && (
                                  <span className="mt-1 truncate font-mono text-[9px] leading-none opacity-80 tabular-nums">
                                    {formatCompactHour(block.startHour)}–{formatCompactHour(block.endHour)}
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
            ) : (
              /* Vue Planning (2nd Google Agenda reference) */
              <div className="max-h-[476px] divide-y divide-line overflow-y-auto rounded-xl border border-black/[0.07] bg-white dark:border-white/[0.06] dark:bg-[#101012]">
                {planningByDay.length === 0 ? (
                  <p className="p-6 text-center text-xs text-fg-muted">
                    Aucune disponibilité commune pour le moment.
                  </p>
                ) : (
                  planningByDay.map(({ dayIndex, blocks }) => (
                    <div key={dayIndex} className="flex gap-3 p-3">
                      <div className="flex w-11 shrink-0 flex-col items-center pt-0.5">
                        <span className="text-[11px] leading-none text-[#52525B]/75 dark:text-[#A1A1AA]/70">
                          {CALENDAR_DAYS_LOWER[dayIndex]}
                        </span>
                        <span className="mt-1 text-lg font-medium leading-none text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                          {getDayNumberLabel(dayIndex, meeting.type, meeting.weekStart)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {blocks.map((block) => {
                          const barClass =
                            block.kind === 'validated'
                              ? 'bg-brand-orange text-white font-semibold'
                              : block.kind === 'best'
                                ? 'bg-brand-blue text-white font-semibold'
                                : 'bg-[#E7E3DC] text-[#27272A] dark:bg-[#242428] dark:text-[#E4E4E7]';
                          const dur = Math.min(3, block.endHour - block.startHour);
                          return (
                            <button
                              key={`${dayIndex}-${block.startHour}-${block.kind}`}
                              type="button"
                              onClick={() => {
                                setInspectedCell({ dayIndex, hour: block.startHour });
                                if (canManageRoom && dur >= meeting.durationHours) {
                                  void handleValidateSlot(
                                    block.kind === 'validated'
                                      ? null
                                      : {
                                          dayIndex,
                                          startHour: block.startHour,
                                          durationHours: meeting.durationHours,
                                        }
                                  );
                                }
                              }}
                              className={`flex h-8 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-xs transition-opacity hover:opacity-90 ${barClass}`}
                            >
                              <span className="truncate font-mono tabular-nums">
                                {formatAgendaHour(block.startHour)}–{formatAgendaHour(block.endHour)}{' '}
                                · {block.count}/{participants.length} libre{block.count > 1 ? 's' : ''}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] uppercase opacity-90">
                                {block.kind === 'validated'
                                  ? 'Validé'
                                  : block.kind === 'best'
                                    ? 'Meilleur'
                                    : canManageRoom && dur >= meeting.durationHours
                                      ? 'Valider'
                                      : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Compact Inspector Bar */}
            {inspectedDetails ? (
              <div className="rounded-lg border border-line bg-surface-deep px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-medium text-fg-strong">
                    {inspectedDetails.dayLabel} · {inspectedDetails.hourLabel}
                  </span>
                  <span className="font-mono text-fg-subtle tabular-nums">
                    {inspectedDetails.availableNames.length}/{participants.length} libres
                  </span>
                </div>
                <p className="mt-1 truncate text-fg-muted">
                  {inspectedDetails.availableNames.length > 0
                    ? `Libres : ${inspectedDetails.availableNames.join(', ')}`
                    : 'Personne de libre sur ce créneau.'}
                  {inspectedDetails.unavailableNames.length > 0
                    ? ` · Indispo : ${inspectedDetails.unavailableNames.join(', ')}`
                    : ''}
                </p>
              </div>
            ) : (
              <p className="font-mono text-[10px] text-fg-subtle">
                Survolez ou cliquez un créneau pour voir qui est disponible.
              </p>
            )}
          </section>
        </div>

        {/* Participants List */}
        <section className="space-y-3 pt-2">
          <h2 className="font-display text-lg font-bold text-fg-strong">
            Participants ({participants.length})
          </h2>
          {participants.length === 0 ? (
            <div className="hub-card p-5 text-sm text-fg-muted">
              Aucun participant enregistré pour l’instant.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {participants.map((p) => {
                const canDeleteParticipant = Boolean(
                  canManageRoom || (user && p.id === user.uid)
                );
                return (
                  <div
                    key={p.id}
                    className="hub-card flex items-start justify-between gap-3 p-3.5"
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
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className={p.mode === 'ai' ? 'hub-chip-orange' : 'hub-chip'}>
                          {MODE_LABELS[p.mode] ?? 'Manuel'}
                        </span>
                        <span className="font-mono text-[10px] text-fg-subtle">
                          {p.freeSlots?.length ?? 0} h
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
                    className="hub-btn-blue px-4 py-2 text-xs"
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
            className="hub-btn-blue shrink-0 px-5 py-2.5 text-sm"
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
              className="hub-btn-blue px-5 py-2.5 text-sm"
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
