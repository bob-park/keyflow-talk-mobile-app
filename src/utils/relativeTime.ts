export interface TimeDict {
  justNow: string;
  minutesAgo(n: number): string;
  hoursAgo(n: number): string;
  daysAgo(n: number): string;
  weekdays: readonly string[];
}

/** The server sends local times without an offset; they are KST. */
export const SERVER_UTC_OFFSET = '+09:00';
// shortcut: display is fixed to KST, not the machine zone; revisit if overseas staff use it.
const OFFSET_MS = 9 * 60 * 60 * 1000;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function parseServerDate(s: string): Date {
  return new Date(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + SERVER_UTC_OFFSET);
}

/** `yyyy-MM-ddTHH:mm:ss.SSS` at the server offset, without an offset: what the server sends. `''` for an invalid date. */
export function toServerDate(date: Date): string {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return Number.isNaN(shifted.getTime()) ? '' : shifted.toISOString().slice(0, 23);
}

/** `yyyy-MM-ddTHH:mm` of `date` at the server offset; `''` for an invalid date. */
export function serverClock(date: Date): string {
  return toServerDate(date).slice(0, 16);
}

export function absoluteTime(date: Date): string {
  return serverClock(date).replace('T', ' ');
}

export function relativeTime(date: Date, now: Date, t: TimeDict): string {
  const diff = now.getTime() - date.getTime();
  if (Number.isNaN(diff)) return '';
  if (diff < MINUTE) return t.justNow;
  if (diff < HOUR) return t.minutesAgo(Math.floor(diff / MINUTE));
  if (diff < DAY) return t.hoursAgo(Math.floor(diff / HOUR));
  if (diff < 7 * DAY) return t.daysAgo(Math.floor(diff / DAY));
  // A week or older: `MM.dd(weekday)`, with the year in front when it is not this year.
  const day = serverClock(date).slice(0, 10);
  const weekday = t.weekdays[new Date(`${day}T00:00:00Z`).getUTCDay()];
  const shown = day.slice(0, 4) === serverClock(now).slice(0, 4) ? day.slice(5) : day;
  return `${shown.replace(/-/g, '.')}(${weekday})`;
}
