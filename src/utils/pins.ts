/** The pinned room ids with `roomId` pinned (first, once) or unpinned. */
export function togglePin(ids: string[], roomId: string, pinned: boolean): string[] {
  if (!pinned) return ids.filter((id) => id !== roomId);
  return ids.includes(roomId) ? ids : [roomId, ...ids];
}

/** The pinned room ids without the rooms that are gone (deleted, or I'm out of them). */
export function prunePinned(ids: string[], goneIds: string[]): string[] {
  return ids.filter((id) => !goneIds.includes(id));
}
