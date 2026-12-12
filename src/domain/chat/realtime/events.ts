import type { AppStateStatus } from 'react-native';

import type { ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';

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
