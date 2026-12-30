import { MeetingType } from '../types';

export interface MeetingIcsParams {
  title: string;
  code: string;
  dayIndex: number; // 0..6 relative to weekStart (or 0=Mon..6=Sun when recurring)
  startHour: number; // supports 0.5 increments (e.g. 7.5 => 07:30)
  durationHours: number; // supports 0.5 increments (e.g. 1.5 => 1h30)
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

function splitHourMinute(hourFloat: number): { hh: number; mm: number } {
  const totalMin = Math.round(hourFloat * 60);
  return { hh: Math.floor(totalMin / 60), mm: totalMin % 60 };
}

function formatFloatingLocal(date: Date, hourFloat: number): string {
  const { hh, mm } = splitHourMinute(hourFloat);
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(hh)}${pad2(mm)}00`;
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
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDay = today.getDay();
  const todayMonIndex = jsDay === 0 ? 6 : jsDay - 1;
  const delta = (dayIndex - todayMonIndex + 7) % 7;
  today.setDate(today.getDate() + delta);
  return today;
}

export function getReminderAlarmTime(startHour: number, offsetMinutes = 30): string {
  const total = Math.max(0, Math.round(startHour * 60) - offsetMinutes);
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${pad2(hh)}:${pad2(mm)}`;
}

export function buildGoogleCalendarUrl(params: MeetingIcsParams): string {
  const startDate = resolveStartDate(params.type, params.dayIndex, params.weekStart);
  const dtStart = formatFloatingLocal(startDate, params.startHour);
  const dtEnd = formatFloatingLocal(startDate, params.startHour + params.durationHours);

  const details = [
    `Salle : ${params.code}`,
    `Disponibles : ${params.participantsCount}/${params.totalParticipants} participants`,
    `Lien : ${params.url}`,
  ].join('\n');

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: `${dtStart}/${dtEnd}`,
    details,
    ctz: 'Africa/Ouagadougou',
  });

  if (params.type === 'recurring') {
    query.set('recur', 'RRULE:FREQ=WEEKLY');
  }

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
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

  const safeTitle = escapeIcsText(params.title);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hub TechGenie//Planification//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:meeting-${params.code.toLowerCase()}@david-hub-os.vercel.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    ...(params.type === 'recurring' ? ['RRULE:FREQ=WEEKLY'] : []),
    `SUMMARY:${safeTitle}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    `URL:${params.url}`,
    // 3 reminders: -30 min, -10 min, and 0 min (exact start time)
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:Rappel (dans 30 min) : ${safeTitle}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:Rappel (dans 10 min) : ${safeTitle}`,
    'TRIGGER:-PT10M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:C’est l’heure : ${safeTitle}`,
    'TRIGGER:PT0M',
    'END:VALARM',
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
