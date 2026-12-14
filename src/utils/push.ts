/** The app icon badge shows at most this many; the icon can't show "300+". */
export const BADGE_MAX = 300;

/** My total unread count as an icon badge number: 0 to 300. */
export function iconBadgeCount(count: number | undefined): number {
  if (count === undefined || !Number.isFinite(count)) return 0;
  return Math.min(Math.max(count, 0), BADGE_MAX);
}

/** The room a push opens: its `data.redirect` must be exactly `/chats/{roomId}`. Anything else opens nothing. */
export function pushRoomId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const { redirect } = data as { redirect?: unknown };
  if (typeof redirect !== 'string') return null;
  return /^\/chats\/([^/?#]+)$/.exec(redirect)?.[1] ?? null;
}

/** My total unread count on the chats tab: hidden at 0, `300+` above the icon badge's cap. */
export function tabBadgeCount(count: number | undefined): string | null {
  if (count === undefined || !Number.isFinite(count) || count <= 0) return null;
  return count > BADGE_MAX ? `${BADGE_MAX}+` : String(count);
}
