export type TabId =
  | 'dashboard'
  | 'academic'
  | 'resources'
  | 'announcements'
  | 'notebook'
  | 'cge'
  | 'sync'
  | 'focus';

export type DayOfWeek = 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

export type Priority = 'haute' | 'moyenne' | 'basse';

export interface Course {
  id: string;
  subject: string;
  day: DayOfWeek;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  room: string;
  teacher: string;
  notes?: string;
  color: string; // hex accent
}

export type EvaluationStatus = 'a_faire' | 'en_cours' | 'rendu';

export interface Evaluation {
  id: string;
  title: string;
  subject: string;
  dueDate: string; // ISO datetime string (YYYY-MM-DDTHH:mm)
  coefficient: number;
  priority: Priority;
  status: EvaluationStatus;
  notes?: string;
}

export type CgeTaskStatus = 'a_faire' | 'en_cours' | 'terminee';

export type ProjectResourceType = 'pdf' | 'folder' | 'video' | 'link';

export interface ProjectResource {
  id: string;
  label: string;
  url: string;
  type: ProjectResourceType;
}

export type VisibilityStatus = 'draft' | 'published';

export interface CgeProject {
  id: string;
  title: string;
  lead: string;
  deadline: string; // YYYY-MM-DD
  progress: number; // 0-100
  description: string;
  status: 'actif' | 'pause' | 'termine';
  visibility?: VisibilityStatus;
  // Optional rich showcase fields (backward-compatible with existing data)
  imageUrl?: string;
  domain?: string;
  summary?: string;
  skillsNeeded?: string[];
  team?: string;
  demoUrl?: string;
  resources?: ProjectResource[];
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CgeTask {
  id: string;
  title: string;
  projectId?: string;
  status: CgeTaskStatus;
  priority: Priority;
  assignee: string;
  deadline: string; // YYYY-MM-DD
}

export interface CgeMeeting {
  id: string;
  title: string;
  date: string; // YYYY-MM-DDTHH:mm
  location: string;
  agenda: string;
  summary: string;
}

export interface HabitItem {
  id: string;
  label: string;
  category: 'corps' | 'mental' | 'etude' | 'sommeil';
}

export interface DailyHabitLog {
  completedIds: string[];
  wakeUpTime?: string;
}

export interface FocusSession {
  id: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  subject?: string;
  completedAt: string; // ISO timestamp
}

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  victory: string;
  improvement: string;
  tomorrowGoal: string;
  mood: 'excellent' | 'bon' | 'moyen' | 'difficile';
  createdAt: string; // ISO timestamp
}

export interface FocusSettings {
  focusMinutes: number;
  breakMinutes: number;
  targetWakeUp: string; // HH:MM
  soundEnabled: boolean;
}

export type AnnouncementCategory = 'Info' | 'Mise à jour' | 'Cours' | 'Événement';

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  linkUrl?: string;
  thumbnailUrl?: string;
  pinned?: boolean;
  visibility?: VisibilityStatus;
  authorName: string;
  createdAt?: string | { toDate: () => Date };
  updatedAt?: string | { toDate: () => Date };
}

export type ResourceCategory =
  | 'Cours PDF'
  | 'Projet électronique'
  | 'Vidéo / Tuto'
  | 'Image / Schéma';

export type ResourceStatus = 'draft' | 'published';

export interface ResourceItem {
  id: string;
  title: string;
  description: string;
  category: ResourceCategory;
  fileUrl: string;
  thumbnailUrl?: string;
  tags?: string[];
  status?: ResourceStatus;
  subType?: string;
  driveFileId?: string;
  previewUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt?: string | { toDate: () => Date };
  updatedAt?: string | { toDate: () => Date };
}

export interface PersonalLinks {
  notebookLmUrl?: string;
  channelUrl?: string;
}

export interface HubData {
  courses: Course[];
  evaluations: Evaluation[];
  cgeProjects: CgeProject[];
  cgeTasks: CgeTask[];
  cgeMeetings: CgeMeeting[];
  habits: HabitItem[];
  habitLogs: Record<string, DailyHabitLog>; // keyed by YYYY-MM-DD
  focusSessions: FocusSession[];
  focusSettings: FocusSettings;
  journalEntries: JournalEntry[];
  personalLinks?: PersonalLinks;
  updatedAt: string;
}

export type MeetingType = 'week' | 'recurring';

export type MeetingDurationHours = 1 | 2 | 3;

export interface MeetingValidatedSlot {
  dayIndex: number; // 0 = Lundi .. 6 = Dimanche
  startHour: number; // 7 .. 21
  durationHours: number; // 1 | 2 | 3
}

export interface Meeting {
  code: string;
  title: string;
  type: MeetingType;
  weekStart?: string; // YYYY-MM-DD (required when type === 'week')
  durationHours: MeetingDurationHours;
  startHour: number; // 7
  endHour: number; // 22
  validatedSlot: MeetingValidatedSlot | null;
  creatorUid: string;
  creatorName: string;
  createdAt?: string | { toDate: () => Date };
}

export type ParticipantMode = 'manual' | 'academic' | 'ai';

export interface MeetingParticipant {
  id: string;
  name: string;
  affiliation?: string;
  mode: ParticipantMode;
  freeSlots: string[]; // "dayIndex-hour" e.g. "5-14"
  updatedAt?: string | { toDate: () => Date };
}

export interface CommonSlotCandidate {
  dayIndex: number;
  startHour: number;
  durationHours: number;
  availableCount: number;
  totalParticipants: number;
  ratio: number; // 0..100
  availableNames: string[];
  unavailableNames: string[];
}

// =============================================================================
// Personal Weekly Planner ("Mon Planning") — local-only versioned state
// =============================================================================

export type PlannerCategory = 'project' | 'class' | 'study' | 'event' | 'break';

export interface PlannerBlock {
  id: string;
  title: string;
  date: string; // Local YYYY-MM-DD (never UTC shifted)
  startMin: number; // Minutes since midnight, multiple of 30 (e.g. 450 = 07:30)
  endMin: number; // Multiple of 30, strictly > startMin
  category: PlannerCategory;
  location?: string;
  notes?: string;
  done: boolean;
  createdAt: string;
  sourceMeetingCode?: string; // Optional dedupe key for Groupe -> Mon Planning bridge
}

export interface PlannerGoal {
  id: string;
  weekStart: string; // Local YYYY-MM-DD (Monday)
  title: string;
  category: PlannerCategory;
  done: boolean;
}

export type SyncMode = 'local' | 'cloud-signed-out' | 'cloud-syncing' | 'cloud-synced' | 'cloud-error';
