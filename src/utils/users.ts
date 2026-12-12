import type { Paged } from '@/shared/api/common.dto';

/** The next page number, or `undefined` after the last page. */
export function nextUserPage(last: Paged<unknown>): number | undefined {
  const next = last.page.number + 1;
  return next < last.page.totalPages ? next : undefined;
}

/** `users` without `excludeId` (me) and without repeats: a page can repeat a user when the directory changes. */
export function uniqueUsers<T extends { id: string }>(users: T[], excludeId?: string): T[] {
  const seen = new Set<string>(excludeId === undefined ? [] : [excludeId]);
  return users.filter((u) => {
    if (seen.has(u.id)) return false;
    seen.add(u.id);
    return true;
  });
}
