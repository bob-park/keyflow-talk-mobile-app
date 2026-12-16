import type { ChatMember, ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';
import type { Paged } from '@/shared/api/common.dto';

import { activeMembers } from './members.ts';
import { compareMessageId } from './messages.ts';
import { parseServerDate } from './relativeTime.ts';

export const ROOM_TITLE_MAX = 255;

/** My rooms as the infinite query caches them: server pages, newest activity first. */
export interface RoomPages {
  pages: Paged<ChatRoom>[];
  pageParams: unknown[];
}

/** Every room loaded so far. */
export function roomsIn(data: RoomPages | undefined): ChatRoom[] {
  return data?.pages.flatMap((p) => p.content ?? []) ?? [];
}

/** Whether any cached rooms list (`lists`: one per search text) has loaded this room. */
export function hasRoom(lists: (RoomPages | undefined)[], roomId: string): boolean {
  return lists.some((data) => roomsIn(data).some((r) => r.id === roomId));
}

/** Applies `change` to each loaded page's rooms. Pages it leaves alone, and data it doesn't change at all, are returned as they are. */
export function mapRoomPages(
  data: RoomPages | undefined,
  change: (rooms: ChatRoom[]) => ChatRoom[],
): RoomPages | undefined {
  if (!data) return data;
  let changed = false;
  const pages = data.pages.map((p) => {
    const content = change(p.content ?? []);
    if (content === p.content) return p;
    changed = true;
    return { ...p, content };
  });
  return changed ? { ...data, pages } : data;
}

/** A room as the sidebar shows it. */
export interface RoomView {
  room: ChatRoom;
  /** The title to show: the other person's name on a direct room with an auto title, else the stored title. */
  title: string;
  /** My member, from the room itself (`GET /v1/chat/rooms/me`). */
  me: ChatMember | null;
  /** Everyone in the room, for the avatars; empty until that list loads. */
  members: ChatMember[];
  last: ChatMessage | null;
  unread: number;
  /** Pinned on this device; the sidebar lists pinned rooms first (`roomListRows`). */
  pinned: boolean;
}

/** What a direct room's title needs: my name and the names of the people I share a two-person room with. */
export interface RoomNames {
  myName: string | null;
  nameOf: Record<string, string | undefined>;
  /** My user id, to find my member in a room that came without it. */
  myId?: string;
}

/**
 * My member of `room`: the one the room carries (`list_rooms`), else mine in its loaded member list. A pinned room
 * loaded by itself (`get_room`) carries none.
 */
export function myMember(
  room: ChatRoom,
  members: ChatMember[] | undefined,
  myId: string | undefined,
): ChatMember | null {
  // `?.`: a server that doesn't send them yet.
  return room.members?.[0] ?? members?.find((m) => m.userId === myId && m.leftAt === null) ?? null;
}

/** The other person's user id when the room's active members are exactly me and one other; else `null`. */
export function directPartnerId(members: ChatMember[], myUserId: string | undefined): string | null {
  const active = activeMembers(members);
  if (active.length !== 2 || !active.some((m) => m.userId === myUserId)) return null;
  return active.find((m) => m.userId !== myUserId)?.userId ?? null;
}

/**
 * A direct room created without a name stores an auto title: both names (`autoRoomTitle`), or one of them in rooms
 * made before that. Such a room shows the partner's name; a title someone chose is kept. `partnerName` is missing for
 * a room that isn't direct, or while its members or that name haven't loaded.
 */
export function roomDisplayTitle(title: string, myName: string | null, partnerName: string | null | undefined): string {
  if (!partnerName) return title;
  // Both orders: the creator's machine may sort the two names differently from this one.
  const auto = [partnerName, myName, myName && `${myName}, ${partnerName}`, myName && `${partnerName}, ${myName}`];
  return auto.includes(title) ? partnerName : title;
}

const NO_PINS: ReadonlySet<string> = new Set();

/**
 * Joins my rooms with their member lists and unread counts, sorted by last activity, newest first, and marks the
 * ones in `pinnedIds`. A count that hasn't loaded (or failed) shows as none. `readingId`: the room on screen in a
 * focused window, which shows no unread while its mark-read is pending.
 */
export function buildRoomViews(
  rooms: ChatRoom[],
  members: Record<string, ChatMember[] | undefined>,
  unread: Record<string, number | undefined>,
  readingId: string | null = null,
  names: RoomNames = { myName: null, nameOf: {} },
  pinnedIds: ReadonlySet<string> = NO_PINS,
): RoomView[] {
  const activity = (v: RoomView) => parseServerDate(v.last?.createdDate ?? v.room.createdDate).getTime();

  return rooms
    .map((room) => {
      const me = myMember(room, members[room.id], names.myId);
      const partnerId = directPartnerId(members[room.id] ?? [], me?.userId);
      return {
        room,
        title: roomDisplayTitle(room.title, names.myName, partnerId ? names.nameOf[partnerId] : undefined),
        me,
        members: members[room.id] ?? [],
        last: room.lastMessage ?? null,
        unread: room.id === readingId ? 0 : (unread[room.id] ?? 0),
        pinned: pinnedIds.has(room.id),
      };
    })
    .sort((a, b) => activity(b) - activity(a));
}

/** Pinned rooms that aren't among the loaded `rooms`: the server pages by last activity, so a quiet one may be far down. */
export function missingPinnedIds(pinnedIds: string[], rooms: ChatRoom[]): string[] {
  const loaded = new Set(rooms.map((r) => r.id));
  return pinnedIds.filter((id) => !loaded.has(id));
}

/** A sidebar row: a room, or the header above the pinned rooms or the rest. */
export type RoomRow = { kind: 'section'; id: 'pinned' | 'chats' } | { kind: 'room'; view: RoomView };

/**
 * The sidebar's rows: `views` in their order, or when `sectioned` and a room is pinned, the pinned rooms first under
 * a header and the rest under another, each group keeping its order. A search result isn't sectioned.
 */
export function roomListRows(views: RoomView[], sectioned = true): RoomRow[] {
  const row = (view: RoomView): RoomRow => ({ kind: 'room', view });
  const pinned = sectioned ? views.filter((v) => v.pinned) : [];
  if (pinned.length === 0) return views.map(row);
  const rest = views.filter((v) => !v.pinned);
  return [
    { kind: 'section', id: 'pinned' },
    ...pinned.map(row),
    ...(rest.length > 0 ? [{ kind: 'section', id: 'chats' } as const] : []),
    ...rest.map(row),
  ];
}

/** The badge text: none for zero, `99+` past 99. */
export function unreadBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

const isNewerOrSame = (message: ChatMessage, last: ChatMessage | null | undefined) =>
  !last || compareMessageId(message.id, last.id) >= 0;

/**
 * Puts a realtime message into its room's `lastMessage`: a newer one, or a fresh copy (edit, delete) of the same
 * one. Returns `rooms` itself when nothing changes.
 */
export function patchLastMessage(rooms: ChatRoom[], message: ChatMessage): ChatRoom[] {
  const hit = rooms.find((r) => r.id === message.roomId);
  if (!hit || !isNewerOrSame(message, hit.lastMessage)) return rooms;
  return rooms.map((r) => (r === hit ? { ...r, lastMessage: message } : r));
}

/**
 * Whether a realtime message adds one to its room's unread count: someone else's, newer than the room's last message
 * (so not an edit or delete echo), in a listed room. The room on screen counts too: it may be scrolled up, its badge
 * is hidden by `buildRoomViews`, and mark-read zeroes the count once the message is seen. Ask before
 * `patchLastMessage`.
 */
export function bumpsUnread(room: ChatRoom | undefined, message: ChatMessage, myId: string): boolean {
  if (!room || message.senderId === myId) return false;
  return !room.lastMessage || compareMessageId(message.id, room.lastMessage.id) > 0;
}

/**
 * Whether a realtime message may raise my total unread count: as `bumpsUnread`, plus someone else's message in a room
 * the list doesn't have yet (the first message right after an invite). Ask before `patchLastMessage`.
 */
export function bumpsTotalUnread(room: ChatRoom | undefined, message: ChatMessage, myId: string): boolean {
  return room ? bumpsUnread(room, message, myId) : message.senderId !== myId;
}

/**
 * Whether a realtime message is announced in a toast: a person's that bumps unread (someone else's, new, in a listed
 * room), in a room that is neither on screen nor muted. A message that arrives twice (room topic and user queue) is new only
 * the first time. Ask before `patchLastMessage`, as `bumpsUnread`.
 */
export function toastsMessage(
  room: ChatRoom | undefined,
  message: ChatMessage,
  myId: string,
  openRoomId: string | null,
  muted: boolean,
): boolean {
  return message.senderId !== null && bumpsUnread(room, message, myId) && room?.id !== openRoomId && !muted;
}

/** A toast's second line: `name: preview`, or whichever of the two there is (the name can't always be had). */
export function toastDescription(senderName: string | undefined, preview: string): string {
  return [senderName, preview].filter(Boolean).join(': ');
}

export function roomTitleError(title: string): 'required' | 'tooLong' | null {
  const trimmed = title.trim();
  if (!trimmed) return 'required';
  return trimmed.length > ROOM_TITLE_MAX ? 'tooLong' : null;
}

/** Rooms whose shown title contains `query` (trimmed), ignoring case. An empty query keeps them all. */
export function filterRooms<T extends { title: string }>(views: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  return q ? views.filter((v) => v.title.toLowerCase().includes(q)) : views;
}

const koCollator = new Intl.Collator('ko');

/** A new room's default title: the invitees' names in Korean (가나다) order, joined with ", ". */
export function autoRoomTitle(names: string[]): string {
  return [...names].sort(koCollator.compare).join(', ');
}

/**
 * The title a new room is created with: what was typed, or for a single invitee both names (mine when known), which
 * `roomDisplayTitle` later shows as the other person's name. Blank otherwise: a group needs a name.
 */
export function newRoomTitle(typed: string, myName: string | null, pickNames: string[]): string {
  const [only] = pickNames;
  if (typed.trim() || pickNames.length !== 1 || only === undefined) return typed.trim();
  return autoRoomTitle(myName ? [myName, only] : [only]);
}
