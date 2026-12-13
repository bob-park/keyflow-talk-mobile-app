import type { ChatMessage } from '@/domain/chat/apis/chat.dto';

import { withLink } from './links.ts';
import { parseServerDate, toServerDate } from './relativeTime.ts';
import type { ReplyTo } from './reply.ts';

const isNumeric = (id: string) => /^\d+$/.test(id);

/** Compares numeric ids exactly (they exceed 2^53). Non-numeric (optimistic) ids sort as newest. */
export function compareMessageId(a: string, b: string): number {
  const na = isNumeric(a);
  const nb = isNumeric(b);
  if (!na || !nb) return Number(!na) - Number(!nb);
  const x = BigInt(a);
  const y = BigInt(b);
  return x === y ? 0 : x > y ? 1 : -1;
}

/** Others' messages newer than `anchorId` (`msgs` ascending): the "new messages" count while scrolled up. */
export function countNewSince(msgs: ChatMessage[], anchorId: string | null, myId: string): number {
  if (anchorId === null) return 0;
  return msgs.filter((m) => m.senderId !== myId && compareMessageId(m.id, anchorId) > 0).length;
}

/** How many pages a room may load on opening to reach the last read message, for the read marker. */
export const READ_MARKER_MAX_PAGES = 10;

/**
 * The message the "read up to here" marker goes above: the first sent message newer than `lastReadId`, when someone
 * else wrote after it. `msgs` is ascending. `null`: nothing unread, or never read (no marker).
 */
export function firstUnreadId(msgs: ChatMessage[], lastReadId: string | null, myId: string): string | null {
  if (lastReadId === null) return null;
  const after = msgs.filter((m) => isNumeric(m.id) && compareMessageId(m.id, lastReadId) > 0);
  return after.some((m) => m.senderId !== myId) ? (after[0]?.id ?? null) : null;
}

/** Whether the loaded messages (ascending) reach back to `lastReadId`, so the marker's place is known. */
export function lastReadLoaded(msgs: ChatMessage[], lastReadId: string): boolean {
  const oldest = msgs.find((m) => isNumeric(m.id));
  return oldest !== undefined && compareMessageId(oldest.id, lastReadId) <= 0;
}

/**
 * The id to mark read: the newest seen message, when the window is focused and it is past `lastReadId`. Never moves
 * backwards, and never to an optimistic (non-numeric) id.
 */
export function markReadTarget(seenId: string | null, lastReadId: string | null, focused: boolean): string | null {
  if (!focused || seenId === null || !isNumeric(seenId)) return null;
  return lastReadId === null || compareMessageId(seenId, lastReadId) > 0 ? seenId : null;
}

/**
 * Messages may have been missed while the link was down, or before the first subscribe: catch up on every arrival
 * at `connected` (`connection` is a `ConnectionState`).
 */
export function isCatchUp(prev: string, next: string): boolean {
  return next === 'connected' && prev !== 'connected';
}

/**
 * A first fetch is in flight (no data yet) and may predate a message we just heard of. `invalidateQueries` would only
 * join that fetch, so it has to be cancelled and started again.
 */
export function restartsFirstLoad(state: { data: unknown; fetchStatus: string } | undefined): boolean {
  return state !== undefined && state.data === undefined && state.fetchStatus === 'fetching';
}

/** `list` is newest first. Replaces the same id or the same optimistic `clientId`, else inserts in id order. */
export function mergeMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const clientId = incoming.metadata?.clientId;
  const rest = list.filter((m) => m.id !== incoming.id && !(clientId && m.metadata?.clientId === clientId));
  const at = rest.findIndex((m) => compareMessageId(m.id, incoming.id) <= 0);
  return at === -1 ? [...rest, incoming] : [...rest.slice(0, at), incoming, ...rest.slice(at)];
}

/**
 * `pages` as in the messages cache. Replaces the message on the page that holds it (an edit can be on any page).
 * An unloaded message older than everything loaded (an edit/delete echo) is left out: on page 0 it would become the
 * next-page cursor and skip the messages in between. Anything else merges into the first page.
 */
export function upsertInPages(pages: ChatMessage[][], incoming: ChatMessage): ChatMessage[][] {
  const at = pages.findIndex((p) => p.some((m) => m.id === incoming.id));
  if (at === -1) {
    const oldest = pages.flat().at(-1);
    if (oldest && compareMessageId(incoming.id, oldest.id) < 0) return pages;
    return [mergeMessage(pages[0] ?? [], incoming), ...pages.slice(1)];
  }
  return pages.map((p, i) => (i === at ? p.map((m) => (m.id === incoming.id ? incoming : m)) : p));
}

/** My own message that the server has (not an optimistic draft) and that isn't deleted. */
export function canDelete(m: ChatMessage, mine: boolean): boolean {
  return mine && !m.deleted && !m.pending && !m.failed;
}

export function canEdit(m: ChatMessage, mine: boolean): boolean {
  return canDelete(m, mine) && m.type === 'TEXT';
}

/** 403/404: the message is gone or no longer mine, so the cached copy is stale. Judged by shape, like ky's `HTTPError`. */
export function isForbiddenOrGone(err: unknown): boolean {
  const status = (err as { response?: { status?: unknown } } | null)?.response?.status;
  return status === 403 || status === 404;
}

/** The bubble shown while a send is in flight. `id` sorts as newest; `clientId` lets the real message replace it. */
export function optimisticMessage(
  roomId: string,
  myId: string,
  contents: string,
  clientId: string,
  now: Date,
  replyTo?: ReplyTo | null,
): ChatMessage {
  const createdDate = toServerDate(now);
  return {
    id: `tmp-${clientId}`,
    roomId,
    type: 'TEXT',
    senderId: myId,
    contents,
    metadata: withLink(replyTo ? { clientId, replyTo } : { clientId }, contents),
    deleted: false,
    attachments: [],
    createdDate,
    createdBy: myId,
    lastModifiedDate: null,
    lastModifiedBy: null,
    pending: true,
  };
}

/** Resends a failed optimistic message with the same id and `clientId`. */
export function retryMessage(m: ChatMessage): ChatMessage {
  return { ...m, pending: true, failed: false };
}

export function isEdited(m: ChatMessage): boolean {
  if (!m.lastModifiedDate) return false;
  return parseServerDate(m.lastModifiedDate).getTime() > parseServerDate(m.createdDate).getTime();
}

export interface SendAttempt {
  draft: ChatMessage;
  status: 'idle' | 'pending' | 'success' | 'error';
}

const attemptClientId = (a: SendAttempt) => a.draft.metadata?.clientId ?? a.draft.id;

/** Whether the latest attempt for `clientId` is still in flight; a retry then would send it twice. */
export function isSending(attempts: SendAttempt[], clientId: string): boolean {
  return attempts.filter((a) => attemptClientId(a) === clientId).pop()?.status === 'pending';
}

/**
 * Appends unsent drafts to ascending server messages. Per `clientId` the latest attempt wins: pending shows dimmed,
 * error shows failed, success shows nothing (the server copy is in the cache). A server copy with the same `clientId` hides it.
 */
export function withDrafts(ascending: ChatMessage[], attempts: SendAttempt[]): ChatMessage[] {
  const latest = new Map<string, SendAttempt>();
  for (const a of attempts) latest.set(attemptClientId(a), a);
  const sent = new Set(ascending.map((m) => m.metadata?.clientId).filter(Boolean));
  const drafts = [...latest.entries()]
    .filter(([clientId, a]) => (a.status === 'pending' || a.status === 'error') && !sent.has(clientId))
    .map(([, a]) => ({ ...a.draft, pending: a.status === 'pending', failed: a.status === 'error' }));
  return drafts.length > 0 ? [...ascending, ...drafts] : ascending;
}

/**
 * The REST server leaves `null` fields out (DESK's serde fills them in), and the ported checks compare with `null`
 * (`senderId === null` is a system message): put them back. Every message from the server goes through this.
 */
export function withMessageNulls(m: ChatMessage): ChatMessage {
  return {
    ...m,
    senderId: m.senderId ?? null,
    contents: m.contents ?? null,
    // Attachments come with the nested `message`, not `messageId`, and their own null fields left out.
    attachments: (m.attachments ?? []).map((a) => ({
      ...a,
      messageId: a.messageId ?? a.message?.id ?? m.id,
      message: a.message ?? null,
      downloadUrl: a.downloadUrl ?? null,
      lastModifiedDate: a.lastModifiedDate ?? null,
      lastModifiedBy: a.lastModifiedBy ?? null,
    })),
    lastModifiedDate: m.lastModifiedDate ?? null,
    lastModifiedBy: m.lastModifiedBy ?? null,
  };
}
