import type {
  Attachment,
  ChatMember,
  ChatMessage,
  ChatRoom,
  RegisterAttachment,
  SendMessage,
} from '@/domain/chat/apis/chat.dto';
import api, { toSearchParams } from '@/shared/api';
import type { Paged } from '@/shared/api/common.dto';
import { withMemberNulls } from '@/utils/members';
import { withMessageNulls } from '@/utils/messages';

const ROOM_PAGE_SIZE = 50;

const roomWithNulls = (room: ChatRoom): ChatRoom => ({
  ...room,
  description: room.description ?? null,
  members: (room.members ?? []).map(withMemberNulls),
  lastMessage: room.lastMessage ? withMessageNulls(room.lastMessage) : null,
  metadata: room.metadata ?? null,
  lastModifiedDate: room.lastModifiedDate ?? null,
  lastModifiedBy: room.lastModifiedBy ?? null,
});

const roomUrl = (id: string) => `api/v1/chat/rooms/${id}`;
const messageUrl = (roomId: string, id: string) => `${roomUrl(roomId)}/messages/${id}`;
const memberUrl = (roomId: string, id: string) => `${roomUrl(roomId)}/members/${id}`;
const attachmentUrl = (roomId: string, messageId: string, id: string) =>
  `${messageUrl(roomId, messageId)}/attachments/${id}`;

// Rooms

/** The rooms I'm in, newest message first, each with my member and its last message. 50 per page. */
export async function listRooms(title: string | null, page = 0) {
  const searchParams = toSearchParams({ page, size: ROOM_PAGE_SIZE, title: title?.trim() || null });
  const paged = await api.get('api/v1/chat/rooms/me', { searchParams }).json<Paged<ChatRoom>>();
  return { ...paged, content: paged.content.map(roomWithNulls) };
}

export async function getRoom(id: string) {
  return roomWithNulls(await api.get(roomUrl(id)).json<ChatRoom>());
}

export async function createRoom(title: string, description: string | null = null) {
  return roomWithNulls(await api.post('api/v1/chat/rooms', { json: { title, description } }).json<ChatRoom>());
}

/** The server replaces `metadata` wholesale, so the room's current one is read and sent back. */
export async function updateRoom(id: string, title: string, description: string | null) {
  const { metadata } = await getRoom(id);
  return roomWithNulls(await api.put(roomUrl(id), { json: { title, description, metadata } }).json<ChatRoom>());
}

export async function deleteRoom(id: string) {
  await api.delete(roomUrl(id));
  return null;
}

// Messages

/** Newest first; `cursor` is the last id of the previous page. A bare array, not `Paged`. */
export async function listMessages(roomId: string, cursor: string | null, size: number) {
  const searchParams = toSearchParams({ size, cursorMessageId: cursor });
  return (await api.get(`${roomUrl(roomId)}/messages`, { searchParams }).json<ChatMessage[]>()).map(withMessageNulls);
}

export async function getMessage(roomId: string, id: string) {
  return withMessageNulls(await api.get(messageUrl(roomId, id)).json<ChatMessage>());
}

export async function sendMessage(roomId: string, req: SendMessage) {
  return withMessageNulls(await api.post(`${roomUrl(roomId)}/messages/send`, { json: req }).json<ChatMessage>());
}

/** `metadata` is the message's current one, resent so the edit keeps it. A FILE message's `contents` is `null`. */
export async function updateMessage(
  roomId: string,
  id: string,
  contents: string | null,
  metadata: ChatMessage['metadata'],
) {
  // Like DESK, metadata is left out when the message has none.
  const json = metadata ? { contents, metadata } : { contents };
  return withMessageNulls(await api.put(messageUrl(roomId, id), { json }).json<ChatMessage>());
}

export async function deleteMessage(roomId: string, id: string) {
  await api.delete(messageUrl(roomId, id));
  return null;
}

// Members

export async function listMembers(roomId: string) {
  return (await api.get(`${roomUrl(roomId)}/members`).json<ChatMember[]>()).map(withMemberNulls);
}

export async function inviteMember(roomId: string, userId: string) {
  return withMemberNulls(await api.post(`${roomUrl(roomId)}/members`, { json: { userId } }).json<ChatMember>());
}

/** Mute on or off. The server's PUT replaces every field, so the member is read first and merged. */
export async function updateMember(roomId: string, id: string, muted: boolean) {
  const { joinedMessageId } = await api.get(memberUrl(roomId, id)).json<ChatMember>();
  // `?? null`: the server leaves a null `joinedMessageId` out, and the PUT replaces every field.
  const json = { muted, joinedMessageId: joinedMessageId ?? null };
  return withMemberNulls(await api.put(memberUrl(roomId, id), { json }).json<ChatMember>());
}

/** Moves the member's `lastReadMessageId` to `messageId`. */
export async function markRead(roomId: string, memberId: string, messageId: string) {
  return withMemberNulls(
    await api.post(`${memberUrl(roomId, memberId)}/read`, { json: { messageId } }).json<ChatMember>(),
  );
}

/** Tells the room I started or stopped typing; nothing is stored. */
export async function sendTyping(roomId: string, memberId: string, typing: boolean) {
  return api.post(`${memberUrl(roomId, memberId)}/typing`, { json: { typing } }).json<ChatMember>();
}

export async function getUnread(roomId: string, memberId: string) {
  const { unread } = await api.get(`${memberUrl(roomId, memberId)}/unread`).json<{ unread: number }>();
  return unread;
}

export async function kickMember(roomId: string, id: string) {
  await api.delete(memberUrl(roomId, id));
  return null;
}

export async function leaveRoom(roomId: string, memberId: string) {
  return withMemberNulls(await api.post(`${memberUrl(roomId, memberId)}/left`).json<ChatMember>());
}

// Attachments

/** Registers a file on the message; PUT its bytes to `uploadUrl` (10 min), then `completeAttachment`. */
export async function registerAttachment(roomId: string, messageId: string, req: RegisterAttachment) {
  return api
    .post(`${messageUrl(roomId, messageId)}/attachments`, { json: req })
    .json<{ attachment: Attachment; uploadUrl: string }>();
}

export async function completeAttachment(roomId: string, messageId: string, id: string) {
  return api.post(`${attachmentUrl(roomId, messageId, id)}/complete`).json<Attachment>();
}

export async function deleteAttachment(roomId: string, messageId: string, id: string) {
  await api.delete(attachmentUrl(roomId, messageId, id));
  return null;
}

/** Fetched again for a fresh `downloadUrl`. */
export async function getAttachment(roomId: string, messageId: string, id: string) {
  return api.get(attachmentUrl(roomId, messageId, id)).json<Attachment>();
}
