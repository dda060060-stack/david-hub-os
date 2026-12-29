import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  CgeMeeting,
  CgeProject,
  CgeTask,
  CgeTaskStatus,
  Course,
  Evaluation,
  FocusSettings,
  HabitItem,
  HubData,
  JournalEntry,
  Notebook,
  PersonalLinks,
  SyncMode,
} from '../types';
import { createSeedData } from '../data/seedData';
import { auth, googleProvider, isFirebaseConfigured } from '../services/firebase';
import {
  exportHubDataJson,
  fetchCloudData,
  loadLocalData,
  saveCloudData,
  saveLocalData,
  subscribeCloudData,
} from '../services/storage';
import { getTodayKey, uid } from '../utils/date';

interface HubContextValue {
  data: HubData;
  syncMode: SyncMode;
  syncError: string | null;
  user: User | null;
  isCloudAvailable: boolean;
  isAuthModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  // Global actions
  resetToSeedData: () => void;
  exportBackup: () => void;
  importBackup: (jsonText: string) => { ok: boolean; error?: string };
  // Auth
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  // Courses
  addCourse: (course: Omit<Course, 'id'>) => void;
  updateCourse: (id: string, patch: Partial<Omit<Course, 'id'>>) => void;
  deleteCourse: (id: string) => void;
  // Evaluations
  addEvaluation: (ev: Omit<Evaluation, 'id'>) => void;
  updateEvaluation: (id: string, patch: Partial<Omit<Evaluation, 'id'>>) => void;
  deleteEvaluation: (id: string) => void;
  // Notebooks
  addNotebook: (nb: Omit<Notebook, 'id'>) => void;
  updateNotebook: (id: string, patch: Partial<Omit<Notebook, 'id'>>) => void;
  deleteNotebook: (id: string) => void;
  // CGE Projects
  addCgeProject: (project: Omit<CgeProject, 'id'>) => void;
  updateCgeProject: (id: string, patch: Partial<Omit<CgeProject, 'id'>>) => void;
  deleteCgeProject: (id: string) => void;
  // CGE Tasks
  addCgeTask: (task: Omit<CgeTask, 'id'>) => void;
  updateCgeTask: (id: string, patch: Partial<Omit<CgeTask, 'id'>>) => void;
  moveCgeTask: (id: string, status: CgeTaskStatus) => void;
  deleteCgeTask: (id: string) => void;
  // CGE Meetings
  addCgeMeeting: (meeting: Omit<CgeMeeting, 'id'>) => void;
  updateCgeMeeting: (id: string, patch: Partial<Omit<CgeMeeting, 'id'>>) => void;
  deleteCgeMeeting: (id: string) => void;
  // Habits & Wake-up
  toggleHabitToday: (habitId: string, dateKey?: string) => void;
  addHabit: (habit: Omit<HabitItem, 'id'>) => void;
  deleteHabit: (id: string) => void;
  setWakeUpLog: (time: string, dateKey?: string) => void;
  // Focus
  logFocusSession: (durationMinutes: number, subject?: string) => void;
  updateFocusSettings: (patch: Partial<FocusSettings>) => void;
  // Journal
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
  updateJournalEntry: (id: string, patch: Partial<Omit<JournalEntry, 'id' | 'createdAt'>>) => void;
  deleteJournalEntry: (id: string) => void;
  // Private per-user links
  updatePersonalLinks: (patch: Partial<PersonalLinks>) => void;
}

const HubContext = createContext<HubContextValue | null>(null);

export const HubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<HubData>(() => loadLocalData());
  const [user, setUser] = useState<User | null>(null);
  const [syncMode, setSyncMode] = useState<SyncMode>(
    isFirebaseConfigured ? 'cloud-signed-out' : 'local'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);

  const ignoreNextCloudSave = useRef(false);
  const cloudSaveTimer = useRef<number | null>(null);

  // Observe Firebase Auth state if configured
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setSyncMode('local');
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setSyncError(null);
      if (!nextUser) {
        // Immediately wipe any previous user's personal links from memory
        setData((prev) => ({
          ...prev,
          notebooks: [],
          personalLinks: {},
        }));
        setSyncMode('cloud-signed-out');
        return;
      }

      // Immediately clear previous account's personal links before fetching the new account
      setData((prev) => ({
        ...prev,
        notebooks: [],
        personalLinks: {},
      }));

      setSyncMode('cloud-syncing');
      try {
        const remote = await fetchCloudData(nextUser.uid);
        if (remote) {
          ignoreNextCloudSave.current = true;
          const seed = createSeedData();
          const merged: HubData = {
            ...seed,
            ...remote,
            notebooks: [],
            personalLinks: remote.personalLinks ?? {},
            focusSettings: { ...seed.focusSettings, ...(remote.focusSettings ?? {}) },
            habitLogs: remote.habitLogs ?? {},
          };
          setData(merged);
          saveLocalData(merged);
        } else {
          // Seed cloud with current local state (without legacy notebooks) on first sign-in
          const localNow = { ...loadLocalData(), notebooks: [], personalLinks: {} };
          await saveCloudData(nextUser.uid, localNow);
        }
        setSyncMode('cloud-synced');
      } catch {
        setSyncError('Impossible de synchroniser vos données pour le moment.');
        setSyncMode('cloud-error');
      }
    });

    return () => unsubAuth();
  }, []);

  // Real-time Firestore listener when signed in
  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;

    const unsub = subscribeCloudData(
      user.uid,
      (remote) => {
        setData((prev) => {
          if (remote.updatedAt && prev.updatedAt && remote.updatedAt <= prev.updatedAt) {
            return prev;
          }
          ignoreNextCloudSave.current = true;
          const seed = createSeedData();
          const merged: HubData = {
            ...seed,
            ...remote,
            focusSettings: { ...seed.focusSettings, ...(remote.focusSettings ?? {}) },
            habitLogs: remote.habitLogs ?? {},
          };
          saveLocalData(merged);
          return merged;
        });
        setSyncMode('cloud-synced');
      },
      (err) => {
        setSyncError(err.message);
        setSyncMode('cloud-error');
      }
    );

    return () => {
      unsub?.();
    };
  }, [user]);

  // Persist changes to localStorage always, and debounced to Firestore when authenticated
  const commit = useCallback(
    (updater: (prev: HubData) => HubData) => {
      setData((prev) => {
        const updated: HubData = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        saveLocalData(updated);
        return updated;
      });
    },
    []
  );

  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;
    if (ignoreNextCloudSave.current) {
      ignoreNextCloudSave.current = false;
      return;
    }

    if (cloudSaveTimer.current) {
      window.clearTimeout(cloudSaveTimer.current);
    }

    setSyncMode('cloud-syncing');
    cloudSaveTimer.current = window.setTimeout(async () => {
      try {
        await saveCloudData(user.uid, data);
        setSyncError(null);
        setSyncMode('cloud-synced');
      } catch {
        setSyncError('Impossible d’enregistrer vos modifications pour le moment.');
        setSyncMode('cloud-error');
      }
    }, 450);

    return () => {
      if (cloudSaveTimer.current) window.clearTimeout(cloudSaveTimer.current);
    };
  }, [data, user]);

  // Global actions
  const resetToSeedData = useCallback(() => {
    const seed = createSeedData();
    saveLocalData(seed);
    setData(seed);
  }, []);

  const exportBackup = useCallback(() => {
    exportHubDataJson(data);
  }, [data]);

  const importBackup = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<HubData>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.courses)) {
          return { ok: false, error: 'Format de sauvegarde JSON invalide.' };
        }
        const seed = createSeedData();
        const merged: HubData = {
          ...seed,
          ...parsed,
          focusSettings: { ...seed.focusSettings, ...(parsed.focusSettings ?? {}) },
          updatedAt: new Date().toISOString(),
        };
        saveLocalData(merged);
        setData(merged);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de lire le fichier JSON.' };
      }
    },
    []
  );

  // Auth methods
  const signInGoogle = useCallback(async () => {
    if (!auth || !googleProvider) return;
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    if (!auth) return;
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUpEmail = useCallback(async (email: string, password: string) => {
    if (!auth) return;
    await createUserWithEmailAndPassword(auth, email, password);
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
  }, []);

  // Courses CRUD
  const addCourse = useCallback(
    (course: Omit<Course, 'id'>) => {
      commit((prev) => ({
        ...prev,
        courses: [...prev.courses, { ...course, id: uid('crs') }],
      }));
    },
    [commit]
  );

  const updateCourse = useCallback(
    (id: string, patch: Partial<Omit<Course, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        courses: prev.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },
    [commit]
  );

  const deleteCourse = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== id),
      }));
    },
    [commit]
  );

  // Evaluations CRUD
  const addEvaluation = useCallback(
    (ev: Omit<Evaluation, 'id'>) => {
      commit((prev) => ({
        ...prev,
        evaluations: [...prev.evaluations, { ...ev, id: uid('eval') }],
      }));
    },
    [commit]
  );

  const updateEvaluation = useCallback(
    (id: string, patch: Partial<Omit<Evaluation, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        evaluations: prev.evaluations.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
    },
    [commit]
  );

  const deleteEvaluation = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        evaluations: prev.evaluations.filter((e) => e.id !== id),
      }));
    },
    [commit]
  );

  // Notebooks CRUD
  const addNotebook = useCallback(
    (nb: Omit<Notebook, 'id'>) => {
      commit((prev) => ({
        ...prev,
        notebooks: [...prev.notebooks, { ...nb, id: uid('nb') }],
      }));
    },
    [commit]
  );

  const updateNotebook = useCallback(
    (id: string, patch: Partial<Omit<Notebook, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }));
    },
    [commit]
  );

  const deleteNotebook = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        notebooks: prev.notebooks.filter((n) => n.id !== id),
      }));
    },
    [commit]
  );

  // CGE Projects CRUD
  const addCgeProject = useCallback(
    (project: Omit<CgeProject, 'id'>) => {
      commit((prev) => ({
        ...prev,
        cgeProjects: [...prev.cgeProjects, { ...project, id: uid('prj') }],
      }));
    },
    [commit]
  );

  const updateCgeProject = useCallback(
    (id: string, patch: Partial<Omit<CgeProject, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        cgeProjects: prev.cgeProjects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [commit]
  );

  const deleteCgeProject = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        cgeProjects: prev.cgeProjects.filter((p) => p.id !== id),
        cgeTasks: prev.cgeTasks.map((t) => (t.projectId === id ? { ...t, projectId: undefined } : t)),
      }));
    },
    [commit]
  );

  // CGE Tasks CRUD
  const addCgeTask = useCallback(
    (task: Omit<CgeTask, 'id'>) => {
      commit((prev) => ({
        ...prev,
        cgeTasks: [...prev.cgeTasks, { ...task, id: uid('tsk') }],
      }));
    },
    [commit]
  );

  const updateCgeTask = useCallback(
    (id: string, patch: Partial<Omit<CgeTask, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        cgeTasks: prev.cgeTasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [commit]
  );

  const moveCgeTask = useCallback(
    (id: string, status: CgeTaskStatus) => {
      commit((prev) => ({
        ...prev,
        cgeTasks: prev.cgeTasks.map((t) => (t.id === id ? { ...t, status } : t)),
      }));
    },
    [commit]
  );

  const deleteCgeTask = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        cgeTasks: prev.cgeTasks.filter((t) => t.id !== id),
      }));
    },
    [commit]
  );

  // CGE Meetings CRUD
  const addCgeMeeting = useCallback(
    (meeting: Omit<CgeMeeting, 'id'>) => {
      commit((prev) => ({
        ...prev,
        cgeMeetings: [...prev.cgeMeetings, { ...meeting, id: uid('mtg') }],
      }));
    },
    [commit]
  );

  const updateCgeMeeting = useCallback(
    (id: string, patch: Partial<Omit<CgeMeeting, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        cgeMeetings: prev.cgeMeetings.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
    },
    [commit]
  );

  const deleteCgeMeeting = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        cgeMeetings: prev.cgeMeetings.filter((m) => m.id !== id),
      }));
    },
    [commit]
  );

  // Habits & Wake-up
  const toggleHabitToday = useCallback(
    (habitId: string, dateKey: string = getTodayKey()) => {
      commit((prev) => {
        const currentLog = prev.habitLogs[dateKey] ?? { completedIds: [] };
        const exists = currentLog.completedIds.includes(habitId);
        const completedIds = exists
          ? currentLog.completedIds.filter((id) => id !== habitId)
          : [...currentLog.completedIds, habitId];
        return {
          ...prev,
          habitLogs: {
            ...prev.habitLogs,
            [dateKey]: { ...currentLog, completedIds },
          },
        };
      });
    },
    [commit]
  );

  const addHabit = useCallback(
    (habit: Omit<HabitItem, 'id'>) => {
      commit((prev) => ({
        ...prev,
        habits: [...prev.habits, { ...habit, id: uid('hab') }],
      }));
    },
    [commit]
  );

  const deleteHabit = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
      }));
    },
    [commit]
  );

  const setWakeUpLog = useCallback(
    (time: string, dateKey: string = getTodayKey()) => {
      commit((prev) => {
        const currentLog = prev.habitLogs[dateKey] ?? { completedIds: [] };
        return {
          ...prev,
          habitLogs: {
            ...prev.habitLogs,
            [dateKey]: { ...currentLog, wakeUpTime: time },
          },
        };
      });
    },
    [commit]
  );

  // Focus
  const logFocusSession = useCallback(
    (durationMinutes: number, subject?: string) => {
      commit((prev) => ({
        ...prev,
        focusSessions: [
          {
            id: uid('foc'),
            date: getTodayKey(),
            durationMinutes,
            subject,
            completedAt: new Date().toISOString(),
          },
          ...prev.focusSessions,
        ],
      }));
    },
    [commit]
  );

  const updateFocusSettings = useCallback(
    (patch: Partial<FocusSettings>) => {
      commit((prev) => ({
        ...prev,
        focusSettings: { ...prev.focusSettings, ...patch },
      }));
    },
    [commit]
  );

  // Journal
  const addJournalEntry = useCallback(
    (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => {
      commit((prev) => ({
        ...prev,
        journalEntries: [
          { ...entry, id: uid('jrn'), createdAt: new Date().toISOString() },
          ...prev.journalEntries,
        ],
      }));
    },
    [commit]
  );

  const updateJournalEntry = useCallback(
    (id: string, patch: Partial<Omit<JournalEntry, 'id' | 'createdAt'>>) => {
      commit((prev) => ({
        ...prev,
        journalEntries: prev.journalEntries.map((j) => (j.id === id ? { ...j, ...patch } : j)),
      }));
    },
    [commit]
  );

  const deleteJournalEntry = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        journalEntries: prev.journalEntries.filter((j) => j.id !== id),
      }));
    },
    [commit]
  );

  // Private per-user links (stored strictly inside users/{uid})
  const updatePersonalLinks = useCallback(
    (patch: Partial<PersonalLinks>) => {
      commit((prev) => ({
        ...prev,
        personalLinks: {
          ...(prev.personalLinks ?? {}),
          ...patch,
        },
      }));
    },
    [commit]
  );

  const value = useMemo<HubContextValue>(
    () => ({
      data,
      syncMode,
      syncError,
      user,
      isCloudAvailable: isFirebaseConfigured,
      isAuthModalOpen,
      setAuthModalOpen,
      resetToSeedData,
      exportBackup,
      importBackup,
      signInGoogle,
      signInEmail,
      signUpEmail,
      signOutUser,
      addCourse,
      updateCourse,
      deleteCourse,
      addEvaluation,
      updateEvaluation,
      deleteEvaluation,
      addNotebook,
      updateNotebook,
      deleteNotebook,
      addCgeProject,
      updateCgeProject,
      deleteCgeProject,
      addCgeTask,
      updateCgeTask,
      moveCgeTask,
      deleteCgeTask,
      addCgeMeeting,
      updateCgeMeeting,
      deleteCgeMeeting,
      toggleHabitToday,
      addHabit,
      deleteHabit,
      setWakeUpLog,
      logFocusSession,
      updateFocusSettings,
      addJournalEntry,
      updateJournalEntry,
      deleteJournalEntry,
      updatePersonalLinks,
    }),
    [
      data,
      syncMode,
      syncError,
      user,
      isAuthModalOpen,
      resetToSeedData,
      exportBackup,
      importBackup,
      signInGoogle,
      signInEmail,
      signUpEmail,
      signOutUser,
      addCourse,
      updateCourse,
      deleteCourse,
      addEvaluation,
      updateEvaluation,
      deleteEvaluation,
      addNotebook,
      updateNotebook,
      deleteNotebook,
      addCgeProject,
      updateCgeProject,
      deleteCgeProject,
      addCgeTask,
      updateCgeTask,
      moveCgeTask,
      deleteCgeTask,
      addCgeMeeting,
      updateCgeMeeting,
      deleteCgeMeeting,
      toggleHabitToday,
      addHabit,
      deleteHabit,
      setWakeUpLog,
      logFocusSession,
      updateFocusSettings,
      addJournalEntry,
      updateJournalEntry,
      deleteJournalEntry,
      updatePersonalLinks,
    ]
  );

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
};

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used inside HubProvider');
  return ctx;
}
