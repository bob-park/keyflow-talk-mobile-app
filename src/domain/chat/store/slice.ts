import type { ChatSession, ChatState } from '@/domain/chat/store/chat.state';
import type { BoundState } from '@/shared/store/rootStore';
import type { ReplyTo } from '@/utils/reply';
import type { TypingMap } from '@/utils/typing';

import type { SlicePattern } from 'zustand';

// Relative: `node --test` loads this file and can't resolve `@/`.
// eslint-disable-next-line no-restricted-imports
import { prunePinned, togglePin } from '../../../utils/pins.ts';

/** Per-room composer text; an empty draft is dropped. */
export function withDraft(drafts: Record<string, string>, roomId: string, text: string): Record<string, string> {
  const rest = { ...drafts };
  delete rest[roomId];
  return text ? { ...rest, [roomId]: text } : rest;
}

/** Per-room reply target; `null` forgets it. */
export function withReply(
  replies: Record<string, ReplyTo>,
  roomId: string,
  reply: ReplyTo | null,
): Record<string, ReplyTo> {
  const rest = { ...replies };
  delete rest[roomId];
  return reply ? { ...rest, [roomId]: reply } : rest;
}

/** Who is typing, by room: `at` is when the member's last `true` arrived; `null` forgets them. */
export function withTyping(
  typing: Record<string, TypingMap>,
  roomId: string,
  userId: string,
  at: number | null,
): Record<string, TypingMap> {
  const room = { ...typing[roomId] };
  if (at === null) {
    if (!(userId in room)) return typing;
    delete room[userId];
  } else {
    room[userId] = at;
  }
  const rest = { ...typing };
  delete rest[roomId];
  return Object.keys(room).length > 0 ? { ...rest, [roomId]: room } : rest;
}

/** The account's chat state as before sign-in. The pins are the device's and stay. */
export function chatSessionDefaults(): ChatSession {
  return {
    selectedRoomId: null,
    editingMessageId: null,
    roomSearch: '',
    connection: 'connecting',
    uploads: {},
    downloads: {},
    drafts: {},
    replies: {},
    typing: {},
  };
}

const createChatSlice: SlicePattern<ChatState, BoundState> = (set) => ({
  ...chatSessionDefaults(),
  pinnedRoomIds: [],
  selectRoom: (id) =>
    set(
      (state) => {
        state.selectedRoomId = id;
      },
      false,
      { type: 'chat/selectRoom' },
    ),
  setEditing: (id) =>
    set(
      (state) => {
        state.editingMessageId = id;
      },
      false,
      { type: 'chat/setEditing' },
    ),
  setRoomSearch: (text) =>
    set(
      (state) => {
        state.roomSearch = text;
      },
      false,
      { type: 'chat/setRoomSearch' },
    ),
  setConnection: (connection) =>
    set(
      (state) => {
        state.connection = connection;
      },
      false,
      { type: 'chat/setConnection' },
    ),
  setUploadProgress: ({ clientId, attachmentIndex, attachmentId, sent, total }) =>
    set(
      (state) => {
        const map = (state.uploads[clientId] ??= {});
        // Same key as `progressIndexKey` (utils/attachments): `node --test` loads this file, so no `@/` import.
        map[`#${attachmentIndex}`] = { sent, total };
        map[attachmentId] = { sent, total };
      },
      false,
      { type: 'chat/setUploadProgress' },
    ),
  clearUpload: (clientId) =>
    set(
      (state) => {
        delete state.uploads[clientId];
      },
      false,
      { type: 'chat/clearUpload' },
    ),
  setDownload: (id, download) =>
    set(
      (state) => {
        if (download) state.downloads[id] = download;
        else delete state.downloads[id];
      },
      false,
      { type: 'chat/setDownload' },
    ),
  setDraft: (roomId, text) =>
    set(
      (state) => {
        state.drafts = withDraft(state.drafts, roomId, text);
      },
      false,
      { type: 'chat/setDraft' },
    ),
  setReply: (roomId, reply) =>
    set(
      (state) => {
        state.replies = withReply(state.replies, roomId, reply);
      },
      false,
      { type: 'chat/setReply' },
    ),
  setTyping: (roomId, userId, at) =>
    set(
      (state) => {
        state.typing = withTyping(state.typing, roomId, userId, at);
      },
      false,
      { type: 'chat/setTyping' },
    ),
  clearTyping: (roomId) =>
    set(
      (state) => {
        if (roomId === undefined) state.typing = {};
        else delete state.typing[roomId];
      },
      false,
      { type: 'chat/clearTyping' },
    ),
  setRoomPinned: (roomId, pinned) =>
    set(
      (state) => {
        state.pinnedRoomIds = togglePin(state.pinnedRoomIds, roomId, pinned);
      },
      false,
      { type: 'chat/setRoomPinned' },
    ),
  prunePinned: (ids) =>
    set(
      (state) => {
        state.pinnedRoomIds = prunePinned(state.pinnedRoomIds, ids);
      },
      false,
      { type: 'chat/prunePinned' },
    ),
  resetChat: () =>
    set(
      (state) => {
        Object.assign(state, chatSessionDefaults());
      },
      false,
      { type: 'chat/resetChat' },
    ),
});

export default createChatSlice;
