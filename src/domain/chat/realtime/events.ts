import type { AppStateStatus } from 'react-native';

import type { ChatMember, ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';

/** A user queue notification is a room: with a last message it brings that message, without one it is an invite. */
export function queueEvent(
  room: ChatRoom,
): { kind: 'message'; message: ChatMessage } | { kind: 'invite'; room: ChatRoom } {
  return room.lastMessage ? { kind: 'message', message: room.lastMessage } : { kind: 'invite', room };
}

/** A room's two topics: its messages and its member events (reads, mutes, typing). */
export function roomTopics(roomId: string): { messages: string; members: string } {
  return { messages: `/topic/rooms/${roomId}`, members: `/topic/rooms/${roomId}/members` };
}

export function userQueue(sub: string): string {
  return `/users/${sub}/queue`;
}

/** The socket runs only in the foreground: entering `active` starts it, leaving `active` stops it. */
export function nextSocketAction(prev: AppStateStatus, next: AppStateStatus): 'start' | 'stop' | null {
  if (prev === next) return null;
  if (next === 'active') return 'start';
  return prev === 'active' ? 'stop' : null;
}

// Broker bodies are untrusted: these check what the handlers read, and anything else is dropped (DESK `incoming`).
function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

/** `attachments` may be missing (the server leaves empty fields out; `withMessageNulls` puts it back), but not off-shape. */
export function isChatMessage(x: unknown): x is ChatMessage {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    typeof x.roomId === 'string' &&
    (x.attachments === undefined || x.attachments === null || Array.isArray(x.attachments))
  );
}

export function isChatMember(x: unknown): x is ChatMember {
  return isObject(x) && typeof x.id === 'string' && typeof x.roomId === 'string' && typeof x.userId === 'string';
}

/** A user queue room: its last message, when there is one, must be a message too. */
export function isChatRoom(x: unknown): x is ChatRoom {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    (x.lastMessage === null || x.lastMessage === undefined || isChatMessage(x.lastMessage))
  );
}
