import type { Paged } from '@/shared/api/common.dto';

/** The next page number, or `undefined` after the last page. */
export function nextUserPage(last: Paged<unknown>): number | undefined {
  const next = last.page.number + 1;
  return next < last.page.totalPages ? next : undefined;
}
