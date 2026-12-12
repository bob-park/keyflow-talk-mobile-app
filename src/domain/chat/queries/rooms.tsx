import { useMemo } from 'react';

import { keepPreviousData, useInfiniteQuery, useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import type { DefaultError, UseQueryResult } from '@tanstack/react-query';

import {
  createRoom,
  deleteRoom,
  getRoom,
  getUnread,
  inviteMember,
  leaveRoom,
  listMessages,
  listRooms,
  updateRoom,
} from '@/domain/chat/apis/chat';
import type { ChatMember, ChatRoom } from '@/domain/chat/apis/chat.dto';
import { membersQuery, membersQueryKey, unreadQueryKey, useChatFailure } from '@/domain/chat/queries/members';
import { usePinnedRoomIds } from '@/domain/chat/queries/pins';
import type { UserSummary } from '@/domain/users/apis/users.dto';
import { userSummaryQuery } from '@/domain/users/queries/userSummary';
import type { Paged } from '@/shared/api/common.dto';
import useAppActive from '@/shared/hooks/useAppActive';
import type { QueryMutationHandle } from '@/shared/queries';
import { useStore } from '@/shared/store/rootStore';
import { createLimiter } from '@/utils/limit';
import { isForbiddenOrGone } from '@/utils/messages';
import { buildRoomViews, directPartnerId, missingPinnedIds, myMember, roomsIn } from '@/utils/rooms';
import type { RoomPages } from '@/utils/rooms';
import { nextUserPage } from '@/utils/users';

const unreadLimit = createLimiter(4);
// Being invited has no realtime event, so poll for new rooms.
const ROOMS_POLL_MS = 60_000;
const NO_ROOMS: ChatRoom[] = [];
/** The pinned rooms loaded one by one, in a list that keeps its identity while they don't change. */
const loadedRooms = (results: UseQueryResult<ChatRoom | null>[]) => results.flatMap((r) => r.data ?? []);

export interface CreatedRoom {
  room: ChatRoom;
  /** Names of the invitees who couldn't be invited. */
  failed: string[];
}

/**
 * My rooms whose title contains `title` (empty: all), newest activity first, as far as they are loaded: `loadMore`
 * brings the next server page. Without a search, a room pinned on this device that the pages haven't reached is
 * loaded by itself, so the list can show it.
 */
export function useRooms(title: string) {
  // shortcut: per-room member (avatars) and unread calls; drop them if the room list ever returns both.
  // store
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const userinfo = useStore((s) => s.userinfo);
  const prunePinned = useStore((s) => s.prunePinned);

  // hooks
  const focused = useAppActive();
  const queryClient = useQueryClient();

  // A server page (50) at a time; the list asks for the next one as it scrolls to the end.
  const roomsQuery = useInfiniteQuery<Paged<ChatRoom>, DefaultError, RoomPages, string[], number>({
    queryKey: ['chat', 'rooms', title],
    queryFn: ({ pageParam }) => listRooms(title || null, pageParam),
    initialPageParam: 0,
    getNextPageParam: nextUserPage,
    // Keep the old list on screen while a new search loads.
    placeholderData: keepPreviousData,
    // Focus refetch also catches being kicked from a room.
    refetchOnWindowFocus: true,
    refetchInterval: ROOMS_POLL_MS,
  });
  const pinnedIds = usePinnedRoomIds();
  const paged = useMemo(() => roomsIn(roomsQuery.data), [roomsQuery.data]);
  // Once the first page is in, so pinned rooms it brings aren't asked for twice. A search shows its results only.
  const missing = title === '' && roomsQuery.isSuccess ? missingPinnedIds(pinnedIds, paged) : [];
  const pinnedRooms = useQueries({
    queries: missing.map((id) => ({
      queryKey: ['chat', 'room', id],
      queryFn: async () => {
        try {
          // `getRoom` sends neither my member nor the last message. The member comes from the member list
          // (`myMember`); the newest message is asked for here, so the row previews and sorts like the others.
          const [room, [lastMessage = null]] = await Promise.all([getRoom(id), listMessages(id, null, 1)]);
          return { ...room, lastMessage };
        } catch (err) {
          if (!isForbiddenOrGone(err)) throw err;
          // Deleted, or I'm no longer in it: the pin goes with it.
          prunePinned([id]);
          return null;
        }
      },
      refetchOnWindowFocus: true,
    })),
    combine: loadedRooms,
  });
  // memorize
  const rooms = useMemo(() => {
    const all = pinnedRooms.length > 0 ? [...paged, ...pinnedRooms] : paged;
    return all.length > 0 ? all : NO_ROOMS;
  }, [paged, pinnedRooms]);
  const pinned = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const myId = userinfo?.sub;

  const members = useQueries({ queries: rooms.map((r) => ({ ...membersQuery(r.id), refetchOnWindowFocus: true })) });
  const unread = useQueries({
    queries: rooms.map((r, i) => {
      const memberId = myMember(r, members[i]?.data, myId)?.id;
      return {
        queryKey: unreadQueryKey(r.id),
        queryFn: () => unreadLimit(() => getUnread(r.id, memberId ?? '')),
        enabled: memberId !== undefined,
        // Realtime messages and mark-read keep it current; `useChatEvents` resyncs it on reconnect.
        // A failed count (say, just kicked) only leaves the badge off: query errors aren't shown.
        refetchOnWindowFocus: true,
      };
    }),
  });

  // A direct room shows the other person's name (`roomDisplayTitle`), so look those people up.
  const myName = userinfo?.name ?? null;
  const partnerIds = [
    ...new Set(
      rooms.flatMap(
        (r, i) => directPartnerId(members[i]?.data ?? [], myMember(r, members[i]?.data, myId)?.userId) ?? [],
      ),
    ),
  ];
  const partners = useQueries({ queries: partnerIds.map((id) => userSummaryQuery(id)) });

  const views = buildRoomViews(
    rooms,
    Object.fromEntries(rooms.map((r, i) => [r.id, members[i]?.data])),
    Object.fromEntries(rooms.map((r, i) => [r.id, unread[i]?.data])),
    // Its mark-read is at most a second away; don't flash a badge meanwhile.
    focused ? selectedRoomId : null,
    { myName, myId, nameOf: Object.fromEntries(partnerIds.map((id, i) => [id, partners[i]?.data?.username])) },
    pinned,
  );

  return {
    rooms: views,
    isLoading: roomsQuery.isPending,
    error: roomsQuery.error,
    /**
     * Every page is loaded and nothing is refetching: a room on a page that hasn't been asked for yet isn't gone.
     */
    settled: roomsQuery.isSuccess && !roomsQuery.isFetching && !roomsQuery.isPlaceholderData && !roomsQuery.hasNextPage,
    hasMore: roomsQuery.hasNextPage,
    isLoadingMore: roomsQuery.isFetchingNextPage,
    loadMore: roomsQuery.fetchNextPage,
    /** Reloads the list and the unread counts from the server (pull to refresh). */
    refresh: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'unread'] }),
      ]),
  };
}

/**
 * Creates a room, then invites `invitees` one by one. Only a failed create is an error (shown inline by the form); the
 * names of invitees who couldn't be invited come back in `failed` and the room is kept.
 */
export function useCreateRoom({ onSuccess, onError }: QueryMutationHandle<CreatedRoom> = {}) {
  // store
  const selectRoom = useStore((s) => s.selectRoom);

  // hooks
  const queryClient = useQueryClient();

  // queries
  const { mutate, isPending } = useMutation<
    CreatedRoom,
    DefaultError,
    { title: string; description: string | null; invitees: UserSummary[] }
  >({
    mutationKey: ['chat', 'rooms', 'create'],
    mutationFn: async ({ title, description, invitees }) => {
      const room = await createRoom(title, description);
      const failed: string[] = [];
      for (const user of invitees) {
        try {
          await inviteMember(room.id, user.id);
        } catch {
          failed.push(user.username);
        }
      }
      return { room, failed };
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
      queryClient.invalidateQueries({ queryKey: membersQueryKey(created.room.id) });
      selectRoom(created.room.id);
      onSuccess?.(created);
    },
    onError: (err) => onError?.(err.message),
  });

  return { createRoom: mutate, isLoading: isPending };
}

/** Edit form: failures show inline in the form (`onError`). */
export function useUpdateRoom({ onSuccess, onError }: QueryMutationHandle<ChatRoom> = {}) {
  // hooks
  const queryClient = useQueryClient();

  // queries
  const { mutate, isPending } = useMutation<
    ChatRoom,
    DefaultError,
    { id: string; title: string; description: string | null }
  >({
    mutationFn: ({ id, title, description }) => updateRoom(id, title, description),
    onSuccess: (room) => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
      onSuccess?.(room);
    },
    onError: (err) => onError?.(err.message),
  });

  return { updateRoom: mutate, isLoading: isPending };
}

/** Leaving or deleting the open room closes it, and its pin goes too. */
function useRoomGone() {
  // store
  const selectRoom = useStore((s) => s.selectRoom);
  const setRoomPinned = useStore((s) => s.setRoomPinned);

  // hooks
  const queryClient = useQueryClient();

  return (roomId: string) => {
    if (useStore.getState().selectedRoomId === roomId) selectRoom(null);
    queryClient.invalidateQueries({ queryKey: ['chat', 'rooms'] });
    queryClient.invalidateQueries({ queryKey: membersQueryKey(roomId) });
    setRoomPinned(roomId, false);
    queryClient.removeQueries({ queryKey: ['chat', 'room', roomId] });
  };
}

export function useLeaveRoom() {
  // hooks
  const onGone = useRoomGone();
  const onFailure = useChatFailure();

  // queries
  const { mutate } = useMutation<ChatMember, DefaultError, ChatMember>({
    mutationFn: (me) => leaveRoom(me.roomId, me.id),
    onSuccess: (_, me) => onGone(me.roomId),
    onError: (err, me) => onFailure(err, me.roomId),
  });

  return { leave: mutate };
}

export function useDeleteRoom() {
  // hooks
  const onGone = useRoomGone();
  const onFailure = useChatFailure();

  // queries
  const { mutate } = useMutation<null, DefaultError, string>({
    mutationFn: (id) => deleteRoom(id),
    onSuccess: (_, id) => onGone(id),
    onError: (err, id) => onFailure(err, id),
  });

  return { deleteRoom: mutate };
}
