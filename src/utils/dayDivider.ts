import { serverClock } from './relativeTime.ts';

export function dayKey(date: Date): string {
  return serverClock(date).slice(0, 10);
}

/** `yyyy-MM-dd (weekday)`; `weekdays` starts at Sunday. `''` for an invalid date. */
export function dayDividerLabel(date: Date, weekdays: readonly string[]): string {
  const day = dayKey(date);
  if (!day) return '';
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${day} (${weekdays[weekday]})`;
}
