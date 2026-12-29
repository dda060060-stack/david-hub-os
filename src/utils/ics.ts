import { MeetingType } from '../types';

export interface MeetingIcsParams {
  title: string;
  code: string;
  dayIndex: number; // 0 = Lundi .. 6 = Dimanche
  startHour: number; // 0..23
  durationHours: number; // 1..3
  weekStart?: string; // YYYY-MM-DD (required when type === 'week')
  type: MeetingType;
  url: string;
  participantsCount: number;
  totalParticipants: number;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatFloatingLocal(date: Date, hour: number): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(hour)}0000`;
}

function formatUtcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(
    date.getUTCHours()
  )}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

function resolveStartDate(type: MeetingType, dayIndex: number, weekStart?: string): Date {
  if (type === 'week' && weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    const [y, m, d] = weekStart.split('-').map(Number);
    return new Date(y, m - 1, d + dayIndex);
  }
  // Recurring: next occurrence of weekday dayIndex (0=Mon..6=Sun) starting from today
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDay = today.getDay(); // 0=Sun..6=Sat
  const todayMonIndex = jsDay === 0 ? 6 : jsDay - 1;
  const delta = (dayIndex - todayMonIndex + 7) % 7;
  today.setDate(today.getDate() + delta);
  return today;
}

export function buildMeetingIcs(params: MeetingIcsParams): string {
  const startDate = resolveStartDate(params.type, params.dayIndex, params.weekStart);
  const dtStart = formatFloatingLocal(startDate, params.startHour);
  const dtEnd = formatFloatingLocal(startDate, params.startHour + params.durationHours);
  const dtStamp = formatUtcStamp(new Date());

  const descriptionLines = [
    `Salle : ${params.code}`,
    `Disponibles : ${params.participantsCount}/${params.totalParticipants} participants`,
    `Lien : ${params.url}`,
  ];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hub TechGenie//Date de rencontre//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:meeting-${params.code.toLowerCase()}@david-hub-os.vercel.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    ...(params.type === 'recurring' ? ['RRULE:FREQ=WEEKLY'] : []),
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    `URL:${params.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadMeetingIcs(params: MeetingIcsParams): void {
  const icsContent = buildMeetingIcs(params);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `rencontre-${params.code.toLowerCase()}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}
