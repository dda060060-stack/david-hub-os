import { MeetingType, PlannerBlock } from '../types';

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

export type ReminderPreset = '30_10' | '10' | '30' | '60' | 'none';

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

function formatIsoDateMinutes(dateIso: string, minutes: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const hh = Math.floor(minutes / 60);
  const mm = minutes % 60;
  return `${y}${pad2(m)}${pad2(d)}T${pad2(hh)}${pad2(mm)}00`;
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

function buildValarms(safeTitle: string, triggers: string[]): string[] {
  const lines: string[] = [];
  for (const trigger of triggers) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:Rappel : ${safeTitle}`,
      `TRIGGER:${trigger}`,
      'END:VALARM'
    );
  }
  return lines;
}

function reminderTriggersForPreset(preset: ReminderPreset): string[] {
  switch (preset) {
    case '10':
      return ['-PT10M'];
    case '30':
      return ['-PT30M'];
    case '60':
      return ['-PT60M'];
    case 'none':
      return [];
    case '30_10':
    default:
      return ['-PT30M', '-PT10M'];
  }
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
    ...buildValarms(safeTitle, ['-PT30M', '-PT10M', 'PT0M']),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

function triggerDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}

export function downloadMeetingIcs(params: MeetingIcsParams): void {
  triggerDownload(buildMeetingIcs(params), `rencontre-${params.code.toLowerCase()}.ics`);
}

export function buildPlannerBlockGoogleUrl(block: PlannerBlock): string {
  const dtStart = formatIsoDateMinutes(block.date, block.startMin);
  const dtEnd = formatIsoDateMinutes(block.date, block.endMin);
  const details = [block.notes?.trim() ?? ''].filter(Boolean).join('\n');

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: block.title,
    dates: `${dtStart}/${dtEnd}`,
    ctz: 'Africa/Ouagadougou',
  });
  if (block.location?.trim()) query.set('location', block.location.trim());
  if (details) query.set('details', details);
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

export function buildPlannerBlocksIcs(
  blocks: PlannerBlock[],
  reminderPreset: ReminderPreset = '30_10'
): string {
  const dtStamp = formatUtcStamp(new Date());
  const triggers = reminderTriggersForPreset(reminderPreset);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hub TechGenie//Mon Planning//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-TIMEZONE:Africa/Ouagadougou',
  ];

  for (const block of blocks) {
    const safeTitle = escapeIcsText(block.title);
    const dtStart = formatIsoDateMinutes(block.date, block.startMin);
    const dtEnd = formatIsoDateMinutes(block.date, block.endMin);

    lines.push(
      'BEGIN:VEVENT',
      `UID:planner-${block.id}@david-hub-os.vercel.app`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Africa/Ouagadougou:${dtStart}`,
      `DTEND;TZID=Africa/Ouagadougou:${dtEnd}`,
      `SUMMARY:${safeTitle}`
    );
    if (block.location?.trim()) {
      lines.push(`LOCATION:${escapeIcsText(block.location.trim())}`);
    }
    if (block.notes?.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(block.notes.trim())}`);
    }
    lines.push(...buildValarms(safeTitle, triggers), 'END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadWeeklyPlannerIcs(
  blocks: PlannerBlock[],
  weekStartIso: string,
  reminderPreset: ReminderPreset = '30_10'
): void {
  triggerDownload(
    buildPlannerBlocksIcs(blocks, reminderPreset),
    `mon-planning-${weekStartIso}.ics`
  );
}

export function downloadPlannerBlockIcs(
  block: PlannerBlock,
  reminderPreset: ReminderPreset = '30_10'
): void {
  triggerDownload(
    buildPlannerBlocksIcs([block], reminderPreset),
    `bloc-${block.date}.ics`
  );
}
