import { useEffect, useRef, useState } from 'react';

import { Alert } from 'react-native';

import * as Notifications from 'expo-notifications';
import { useIsFocused } from 'expo-router';

import { queryOptions, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DefaultError, QueryClient } from '@tanstack/react-query';

import { getMyUnread, inviteMember, kickMember, listMembers, markRead, updateMember } from '@/domain/chat/apis/chat';
import type { ChatMember } from '@/domain/chat/apis/chat.dto';
import useAppActive from '@/shared/hooks/useAppActive';
import { isForbiddenOrGone, markReadTarget } from '@/utils/messages';
import { iconBadgeCount } from '@/utils/push';
import { mapRoomPages } from '@/utils/rooms';
import type { RoomPages } from '@/utils/rooms';
import { createThrottle } from '@/utils/throttle';

import { HTTPError } from 'ky';
import { useTranslation } from 'react-i18next';

const MARK_READ_THROTTLE_MS = 1000;

export const membersQueryKey = (roomId: string) => ['chat', 'members', roomId];
/** My unread count in the room: loaded from the server, then kept current by realtime messages and mark-read. */
export const unreadQueryKey = (roomId: string) => ['chat', 'unread', roomId];

/** My unread count across all rooms: under the `['chat', 'unread']` prefix, so a socket catch-up reloads it too. */
export const myUnreadQueryKey = ['chat', 'unread', 'me'];

/**
 * Mount once, in the signed-in area: keeps the app icon badge at my total unread count, and returns that count for the
 * chats tab. Unmounting is sign-out.
 */
export function useIconBadge(): number | undefined {
  // queries
  const { data } = useQuery({ queryKey: myUnreadQueryKey, queryFn: getMyUnread, refetchOnWindowFocus: true });

  // useEffect
  useEffect(() => {
    if (data === undefined) return;
    Notifications.setBadgeCountAsync(iconBadgeCount(data)).catch(() => {});
  }, [data]);

  useEffect(
    () => () => {
      Notifications.setBadgeCountAsync(0).catch(() => {});
    },
    [],
  );
  return data;
}

export function membersQuery(roomId: string) {
  return queryOptions({ queryKey: membersQueryKey(roomId), queryFn: () => listMembers(roomId) });
}

/** A 403/404 means our copy of the room is stale (kicked, deleted, no longer owner): reload it. */
function refreshIfStale(queryClient: QueryClient, err: unknown, roomId: string): boolean {
  if (!isForbiddenOrGone(err)) return false;
  queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
  queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) });
  return true;
}

/**
 * Member and room mutations report failures in an alert (DESK: a toast). A 403/404 means our copy of the room is
 * stale (kicked, deleted, no longer owner), so reload it.
 */
export function useChatFailure() {
  // hooks
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return (err: unknown, roomId: string) => {
    const stale = refreshIfStale(queryClient, err, roomId);
    // An HTTPError reached the server; anything else (TypeError, timeout) didn't.
    Alert.alert(
      stale ? t('chat.notAllowed') : err instanceof HTTPError ? t('chat.serverError') : t('chat.networkError'),
    );
  };
}

/**
 * No alert: the invite screen shows the outcome itself through the `invite(vars, { onSuccess, onError })` callbacks.
 */
export function useInviteMember(roomId: string) {
  // hooks
  const queryClient = useQueryClient();

  // queries
  const { mutate, isPending } = useMutation<ChatMember, DefaultError, { userId: string; name: string }>({
    mutationFn: ({ userId }) => inviteMember(roomId, userId),
    // Returned, so the invite stays pending until the members list has the new member: no double invite meanwhile.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) }),
    onError: (err) => {
      refreshIfStale(queryClient, err, roomId);
    },
  });

  return { invite: mutate, isLoading: isPending };
}

export function useKickMember(roomId: string) {
  // hooks
  const queryClient = useQueryClient();
  const onFailure = useChatFailure();

  // queries
  const { mutate } = useMutation<null, DefaultError, ChatMember>({
    mutationFn: (member) => kickMember(roomId, member.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) });
    },
    onError: (err) => onFailure(err, roomId),
  });

  return { kick: mutate };
}

export function useToggleMute(roomId: string) {
  // hooks
  const queryClient = useQueryClient();
  const onFailure = useChatFailure();

  // queries
  const mutationKey = ['chat', 'mute', roomId];
  const { mutate } = useMutation<ChatMember, DefaultError, ChatMember>({
    mutationKey,
    mutationFn: (me) => updateMember(roomId, me.id, !me.muted),
    // `updateMember` reads then writes the member (DESK held a per-member lock): run one toggle at a time.
    scope: { id: `mute-${roomId}` },
    // Returned, so the toggle stays pending until `me.muted` is fresh: a toggle from a stale `me` would be a no-op.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) }),
        // The room list reads my mute from the room itself.
        queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] }),
      ]),
    onError: (err) => onFailure(err, roomId),
  });
  // Across hook instances: the sheet that started the toggle may be closed and reopened.
  const pending = useIsMutating({ mutationKey }) > 0;

  return { toggleMute: mutate, isLoading: pending };
}

/**
 * Moves my `lastReadMessageId` up to `seenId` (the newest message I've seen) while the app is active, at most once a
 * second (the first at once, the latest at the end of each second), so a busy room still gets marked. Leaving the
 * room (unmount) sends a pending one now; going to the background drops it. The cached member and the room's unread
 * count update at once and roll back if the request fails; a failed id isn't retried.
 */
export function useMarkRead(roomId: string, myId: string, seenId: string | null) {
  // ref
  const failedRef = useRef<string | null>(null);

  // hooks
  const queryClient = useQueryClient();
  const appActive = useAppActive();
  // members, invite or the viewer pushed over the room: it isn't being read
  const screenFocused = useIsFocused();
  const focused = appActive && screenFocused;

  // queries
  const { data: members } = useQuery(membersQuery(roomId));
  const me = members?.find((m) => m.userId === myId && m.leftAt === null);
  const { mutate } = useMutation<
    ChatMember,
    DefaultError,
    { memberId: string; lastReadMessageId: string },
    { members: ChatMember[] | undefined; unread: number | undefined }
  >({
    // Silent: a missed mark-read only leaves the badge up.
    mutationFn: ({ memberId, lastReadMessageId }) => markRead(roomId, memberId, lastReadMessageId),
    onMutate: async ({ memberId, lastReadMessageId }) => {
      await queryClient.cancelQueries({ queryKey: membersQueryKey(roomId) });
      const previous = queryClient.getQueryData<ChatMember[]>(membersQueryKey(roomId));
      queryClient.setQueryData<ChatMember[]>(membersQueryKey(roomId), (old) =>
        old?.map((m) => (m.id === memberId ? { ...m, lastReadMessageId } : m)),
      );
      // A count requested before this mark-read would land after it and bring the old number back.
      await queryClient.cancelQueries({ queryKey: unreadQueryKey(roomId) });
      const unread = queryClient.getQueryData<number>(unreadQueryKey(roomId));
      queryClient.setQueryData<number>(unreadQueryKey(roomId), (n) => (n === undefined ? n : 0));
      // My member in the room list, so a later visit doesn't start from the old read position.
      queryClient.setQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] }, (old) =>
        mapRoomPages(old, (rooms) =>
          rooms.some((r) => r.id === roomId)
            ? rooms.map((r) =>
                r.id === roomId
                  ? { ...r, members: r.members?.map((m) => (m.id === memberId ? { ...m, lastReadMessageId } : m)) }
                  : r,
              )
            : rooms,
        ),
      );
      return { members: previous, unread };
    },
    onError: (_, { lastReadMessageId }, previous) => {
      failedRef.current = lastReadMessageId;
      if (previous?.members) queryClient.setQueryData(membersQueryKey(roomId), previous.members);
      if (previous?.unread !== undefined) queryClient.setQueryData(unreadQueryKey(roomId), previous.unread);
      // The room list's copy of my read position was moved too; take the server's back.
      queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
    },
    // The cancel above may have dropped a refetch (say, after a mute toggle), so reload either way.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) });
      queryClient.invalidateQueries({ queryKey: myUnreadQueryKey });
    },
  });

  const memberId = me?.id;
  const target = me ? markReadTarget(seenId, me.lastReadMessageId, focused) : null;

  // `mutate` is stable, so one throttle per mounted room is enough.
  const [throttle] = useState(() =>
    createThrottle<{ memberId: string; lastReadMessageId: string }>(MARK_READ_THROTTLE_MS, (v) => mutate(v)),
  );

  // useEffect
  useEffect(() => {
    if (!memberId || !target || target === failedRef.current) {
      // In the background, or nothing newer to mark: a pending one is no longer wanted.
      throttle.cancel();
      return;
    }
    throttle.push({ memberId, lastReadMessageId: target });
  }, [target, memberId, throttle]);

  // A room switch unmounts this; don't lose what was read in the last second.
  useEffect(() => () => throttle.flush(), [throttle]);
}
