import { useContext, useEffect, useRef, useState } from 'react';

import { AppState, type AppStateStatus } from 'react-native';

import { useRouter } from 'expo-router';

import { useQueryClient } from '@tanstack/react-query';

import type { ChatMember, ChatMessage } from '@/domain/chat/apis/chat.dto';
import { openRoom } from '@/domain/chat/navigation';
import { membersQueryKey, myUnreadQueryKey } from '@/domain/chat/queries/members';
import { applyServerMessage, messagesQueryKey, restartFirstLoad } from '@/domain/chat/queries/messages';
import {
  isChatMember,
  isChatMessage,
  isChatRoom,
  nextSocketAction,
  queueEvent,
  roomTopics,
  userQueue,
} from '@/domain/chat/realtime/events';
import { createChatSocket } from '@/domain/chat/realtime/socket';
import type { ConnectionState } from '@/domain/chat/store/chat.state';
import { userSummaryQuery } from '@/domain/users/queries/userSummary';
import { getAuthHandlers } from '@/shared/api/authHooks';
import { NotificationContext } from '@/shared/providers/notification/NotificationProvider';
import { useStore } from '@/shared/store/rootStore';
import { applyMemberEvent, withMemberNulls } from '@/utils/members';
import { isCatchUp, withMessageNulls } from '@/utils/messages';
import {
  bumpsTotalUnread,
  directPartnerId,
  hasRoom,
  mapRoomPages,
  myMember,
  roomDisplayTitle,
  roomsIn,
  toastDescription,
  toastsMessage,
} from '@/utils/rooms';
import type { RoomPages } from '@/utils/rooms';

import { useTranslation } from 'react-i18next';

/** What a dropped link (or the gap before the first subscribe) can leave stale. */
const CATCH_UP_KEYS = [
  ['chat', 'messages'],
  ['chat', 'rooms'],
  ['chat', 'unread'],
  ['chat', 'members'],
];

/**
 * Mount once, in the signed-in area: runs the STOMP socket while the app is in the foreground, feeds messages into the
 * caches, tracks the connection, and keeps the subscription on the open room (the user queue, always subscribed,
 * brings the other rooms' news). Member events (a read, a mute, typing) patch the members lists; an invite reloads the
 * rooms list. A new message in a room that is neither open nor muted is announced in a toast that opens the room; it
 * names the sender, so it waits for a name that isn't cached yet.
 * Unmounting stops the socket. It is not only sign-out (React Native also unmounts the tree as iOS terminates the
 * app), so the chat session state is reset by the logout itself, not here.
 */
export default function useChatEvents() {
  // store
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const myId = useStore((s) => s.userinfo)?.sub ?? '';
  const clearTyping = useStore((s) => s.clearTyping);

  // context
  const { showToast } = useContext(NotificationContext);

  // hooks
  const queryClient = useQueryClient();
  const router = useRouter();
  const { t } = useTranslation();

  // ref
  // The handlers below are set up once; they read my id as of each event.
  const myIdRef = useRef(myId);
  myIdRef.current = myId;
  const toastRef = useRef({ showToast, router, t });
  toastRef.current = { showToast, router, t };

  // state
  const [socket] = useState(() =>
    createChatSocket({
      getToken: () => getAuthHandlers()?.getAccessToken() ?? '',
      refreshToken: () => getAuthHandlers()?.refreshAccessToken() ?? Promise.reject(new Error('signed out')),
      // Every arrival at `connected` reloads what the socket may have missed meanwhile.
      onState: (next: ConnectionState) => {
        const { connection, clearTyping, setConnection } = useStore.getState();
        if (isCatchUp(connection, next)) {
          for (const queryKey of CATCH_UP_KEYS) {
            queryClient.invalidateQueries({ queryKey });
            // A first load in flight would only be joined; it may predate the subscribe.
            for (const q of queryClient.getQueryCache().findAll({ queryKey })) {
              restartFirstLoad(queryClient, q.queryKey);
            }
          }
        }
        // Typing marks can't be trusted across a dropped link: their `false` may have been missed.
        if (next !== 'connected') clearTyping();
        setConnection(next);
      },
    }),
  );

  // handlers
  const handlersRef = useRef({
    message: (roomId: string, raw: ChatMessage) => {
      const message = withMessageNulls(raw);
      // Their message is what the typing dots were announcing.
      if (message.senderId) useStore.getState().setTyping(roomId, message.senderId, null);
      // A room the list hasn't loaded (the first message right after an invite): the patch below can't add it.
      const lists = queryClient.getQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] }).map(([, data]) => data);
      const known = hasRoom(lists, roomId);
      // Asked before the apply: it moves the room's last message, which is what tells a new message from an echo.
      const room = lists.flatMap(roomsIn).find((r) => r.id === roomId);
      const members = queryClient.getQueryData<ChatMember[]>(membersQueryKey(roomId));
      const me = room ? myMember(room, members, myIdRef.current) : null;
      const { selectedRoomId, userinfo } = useStore.getState();
      const toasts = toastsMessage(room, message, myIdRef.current, selectedRoomId, me?.muted ?? false);
      const bumpsTotal = bumpsTotalUnread(room, message, myIdRef.current);
      applyServerMessage(queryClient, roomId, message, { myId: myIdRef.current });
      // Joins a read already under way, so a burst of messages costs one request at a time.
      if (bumpsTotal) queryClient.invalidateQueries({ queryKey: myUnreadQueryKey }, { cancelRefetch: false });
      if (room && toasts && message.senderId) {
        const preview = message.type === 'FILE' ? toastRef.current.t('chat.attachment') : (message.contents ?? '');
        // The sender's name leads the preview: awaited when it isn't cached, dropped when it can't be had.
        queryClient
          .ensureQueryData(userSummaryQuery(message.senderId))
          .then(
            (sender) => sender.username,
            () => undefined,
          )
          .then((senderName) => {
            // Opened while the name was on its way.
            if (useStore.getState().selectedRoomId === roomId) return;
            // The rooms list's title, from what is cached: a direct room shows the partner's name.
            const partnerId = directPartnerId(members ?? [], me?.userId);
            const partner = partnerId ? queryClient.getQueryData(userSummaryQuery(partnerId).queryKey) : undefined;
            toastRef.current.showToast({
              title: roomDisplayTitle(room.title, userinfo?.name ?? null, partner?.username),
              description: toastDescription(senderName, preview),
              onPress: () => openRoom(toastRef.current.router, roomId),
            });
          });
      }
      // After the apply, and joining a rooms read it has just restarted, so one message costs one request.
      if (!known) queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] }, { cancelRefetch: false });
    },
    // A member of the open room read up to a message or otherwise changed: patch the lists that hold members, so the
    // per-message unread counts drop at once. A typing mark is not a change to the member.
    member: (roomId: string, raw: ChatMember) => {
      const member = withMemberNulls(raw);
      if (typeof member.typing === 'boolean') {
        // Never my own typing, nor someone who has left.
        if (member.userId !== myIdRef.current && member.leftAt === null) {
          useStore.getState().setTyping(roomId, member.userId, member.typing ? Date.now() : null);
        }
        return;
      }
      const key = membersQueryKey(roomId);
      const list = queryClient.getQueryData<ChatMember[]>(key);
      const next = list && applyMemberEvent(list, member);
      if (!next) {
        // Not loaded, someone new, or someone who left: the server's list is the answer.
        queryClient.invalidateQueries({ queryKey: key });
        return;
      }
      queryClient.setQueryData(key, next);
      // The room list carries my own member; keep its read position in step.
      queryClient.setQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] }, (old) =>
        mapRoomPages(old, (rooms) =>
          rooms.some((r) => r.id === roomId && r.members?.some((m) => m.id === member.id))
            ? rooms.map((r) =>
                r.id === roomId ? { ...r, members: applyMemberEvent(r.members, member) ?? r.members } : r,
              )
            : rooms,
        ),
      );
    },
  });

  // useEffect
  // The socket runs only in the foreground.
  useEffect(() => {
    if (AppState.currentState === 'active') socket.start();
    // RN types `currentState` as a plain string.
    let prev = (AppState.currentState ?? 'unknown') as AppStateStatus;
    const subscription = AppState.addEventListener('change', (next) => {
      const action = nextSocketAction(prev, next);
      prev = next;
      if (action === 'start') socket.start();
      if (action === 'stop') socket.stop();
    });

    return () => {
      subscription.remove();
      socket.stop();
    };
  }, [socket]);

  // A user queue notification is a room: with a last message, that message; without one, I was invited.
  useEffect(() => {
    if (!myId) return;

    return socket.subscribe(userQueue(myId), (body) => {
      if (!isChatRoom(body)) return console.warn('realtime: unreadable user queue body');
      const room = body;
      const event = queueEvent(room);
      if (event.kind === 'message') handlersRef.current.message(room.id, event.message);
      else queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
    });
  }, [socket, myId, queryClient]);

  // Only the open room's topics are subscribed.
  useEffect(() => {
    if (!selectedRoomId) return;

    const topics = roomTopics(selectedRoomId);
    const offMessages = socket.subscribe(topics.messages, (body) => {
      if (!isChatMessage(body)) return console.warn(`realtime: unreadable message body in room ${selectedRoomId}`);
      handlersRef.current.message(selectedRoomId, body);
    });
    const offMembers = socket.subscribe(topics.members, (body) => {
      if (!isChatMember(body)) return console.warn(`realtime: unreadable member body in room ${selectedRoomId}`);
      handlersRef.current.member(selectedRoomId, body);
    });
    // Edits and deletes made while this room wasn't subscribed never arrived. Reload after the subscribe is on its way.
    queryClient.invalidateQueries({ queryKey: messagesQueryKey(selectedRoomId) });

    return () => {
      offMessages();
      offMembers();
      // A room that is no longer subscribed sends no `typing: false`, so its marks go with it.
      clearTyping(selectedRoomId);
    };
  }, [socket, selectedRoomId, queryClient, clearTyping]);
}
