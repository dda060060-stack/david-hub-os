import { HubData } from '../types';

/**
 * Neutral empty initial state.
 * No pre-filled courses, evaluations, notebooks, focus sessions, or sample projects.
 */
export function createSeedData(): HubData {
  return {
    courses: [],
    evaluations: [],
    cgeProjects: [],
    cgeTasks: [],
    cgeMeetings: [],
    habits: [],
    habitLogs: {},
    focusSessions: [],
    focusSettings: {
      focusMinutes: 25,
      breakMinutes: 5,
      targetWakeUp: '05:30',
      soundEnabled: true,
    },
    journalEntries: [],
    personalLinks: {},
    updatedAt: new Date().toISOString(),
  };
}
