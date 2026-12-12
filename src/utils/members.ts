import type { ChatMember, ChatMessage } from '@/domain/chat/apis/chat.dto';

import { compareMessageId } from './messages.ts';
import { parseServerDate } from './relativeTime.ts';

/** Members still in the room; the server keeps members who left, with `leftAt` set. */
export function activeMembers(members: ChatMember[]): ChatMember[] {
  return members.filter((m) => m.leftAt === null);
}

export function isAlreadyMember(members: ChatMember[], userId: string): boolean {
  return members.some((m) => m.userId === userId && m.leftAt === null);
}

/** The owner may kick anyone else still in the room. */
export function canKick(me: ChatMember | null, member: ChatMember): boolean {
  return !!me?.owner && member.userId !== me.userId && member.leftAt === null;
}

/** Adds `user` to the picked invitees unless someone with the same id is already there (then the same list). */
export function addPick<T extends { id: string }>(picks: T[], user: T): T[] {
  return picks.some((p) => p.id === user.id) ? picks : [...picks, user];
}

export function removePick<T extends { id: string }>(picks: T[], id: string): T[] {
  return picks.filter((p) => p.id !== id);
}

/**
 * The members list after a `chat://member` event about a stored change (a read, a mute). `null`: the list can't be
 * patched (someone not in it, or someone who left) and must be loaded again. A read position never moves back: my
 * own optimistic mark-read may be ahead of an event that was sent before it.
 */
export function applyMemberEvent(list: ChatMember[], incoming: ChatMember): ChatMember[] | null {
  if (incoming.leftAt !== null || !list.some((m) => m.id === incoming.id)) return null;
  return list.map((m) => {
    if (m.id !== incoming.id) return m;
    // `typing` belongs to the event, not to the member.
    const next = { ...incoming };
    delete next.typing;
    const behind =
      next.lastReadMessageId === null ||
      (m.lastReadMessageId !== null && compareMessageId(next.lastReadMessageId, m.lastReadMessageId) < 0);
    return behind ? { ...next, lastReadMessageId: m.lastReadMessageId } : next;
  });
}

/**
 * How many members still have to read `message`: those in the room who were there when it was sent, other than its
 * sender, whose read position is before it. 0 (nothing shown) for a message that isn't a sent user message, and
 * until the members are loaded.
 */
export function unreadCount(message: ChatMessage, members: ChatMember[] | undefined): number {
  if (!members || message.deleted || message.pending || message.failed || message.senderId === null) return 0;
  const sentAt = parseServerDate(message.createdDate).getTime();
  return members.filter(
    (m) =>
      m.leftAt === null &&
      m.userId !== message.senderId &&
      // `joinedMessageId` is never filled in, so the join time tells who was there.
      parseServerDate(m.joinAt).getTime() <= sentAt &&
      (m.lastReadMessageId === null || compareMessageId(m.lastReadMessageId, message.id) < 0),
  ).length;
}

/**
 * The REST server leaves `null` fields out of a member (DESK's serde fills them in), and the checks here compare with
 * `null`: put them back. Every member from the server goes through this.
 */
export function withMemberNulls(m: ChatMember): ChatMember {
  return {
    ...m,
    lastReadMessageId: m.lastReadMessageId ?? null,
    joinedMessageId: m.joinedMessageId ?? null,
    leftAt: m.leftAt ?? null,
  };
}
