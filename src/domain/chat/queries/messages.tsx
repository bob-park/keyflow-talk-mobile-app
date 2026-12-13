import { Alert } from 'react-native';

import { randomUUID } from 'expo-crypto';

import { useInfiniteQuery, useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import type { DefaultError, InfiniteData, QueryClient } from '@tanstack/react-query';

import { deleteMessage, listMessages, sendMessage, updateMessage } from '@/domain/chat/apis/chat';
import type { ChatMessage } from '@/domain/chat/apis/chat.dto';
import { unreadQueryKey, useChatFailure } from '@/domain/chat/queries/members';
import type { QueryMutationHandle } from '@/shared/queries';
import { useStore } from '@/shared/store/rootStore';
import { withLink } from '@/utils/links';
import {
  isForbiddenOrGone,
  isSending,
  mergeMessage,
  optimisticMessage,
  restartsFirstLoad,
  retryMessage,
  upsertInPages,
} from '@/utils/messages';
import type { SendAttempt } from '@/utils/messages';
import type { ReplyTo } from '@/utils/reply';
import { bumpsUnread, mapRoomPages, patchLastMessage, roomsIn } from '@/utils/rooms';
import type { RoomPages } from '@/utils/rooms';

import { useTranslation } from 'react-i18next';

const PAGE_SIZE = 30;
const NO_PAGES: ChatMessage[][] = [];

/** `applyServerMessage` puts live, edited and deleted messages into this key. */
export const messagesQueryKey = (roomId: string) => ['chat', 'messages', roomId];

/** One FILE message from `GET /messages/{id}`, the source of its attachment list. */
export const messageDetailKey = (roomId: string, messageId: string) => ['chat', 'message', roomId, messageId];

/** Applies `fn` to the newest page; does nothing while the room isn't loaded. */
function updateFirstPage(queryClient: QueryClient, roomId: string, fn: (page: ChatMessage[]) => ChatMessage[]) {
  queryClient.setQueryData<InfiniteData<ChatMessage[], string | null>>(
    messagesQueryKey(roomId),
    (old) => old && { ...old, pages: [fn(old.pages[0] ?? []), ...old.pages.slice(1)] },
  );
}

/**
 * When `queryKey`'s first fetch is in flight it may predate a message we just heard of, and `invalidateQueries` would
 * only join it: cancel it (it reverts to pending) and fetch again. Returns whether it did.
 */
export function restartFirstLoad(queryClient: QueryClient, queryKey: readonly unknown[]): boolean {
  if (!restartsFirstLoad(queryClient.getQueryState(queryKey))) return false;
  queryClient
    .cancelQueries({ queryKey, exact: true })
    .then(() => queryClient.refetchQueries({ queryKey, exact: true }));
  return true;
}

/**
 * Puts a server copy (new, edited or deleted) into the room's messages and the room-list preview. With `live` (a
 * realtime arrival), someone else's new message also adds to the unread count. A messages cache still on its first
 * load can't take it, so that load starts over.
 */
export function applyServerMessage(
  queryClient: QueryClient,
  roomId: string,
  message: ChatMessage,
  live?: { myId: string },
) {
  restartFirstLoad(queryClient, messagesQueryKey(roomId));
  queryClient.setQueryData<InfiniteData<ChatMessage[], string | null>>(
    messagesQueryKey(roomId),
    (old) => old && { ...old, pages: upsertInPages(old.pages, message) },
  );

  // Before the patch below: the room's current last message tells a new message from an edit or delete echo.
  const room = queryClient
    .getQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] })
    .flatMap(([, data]) => roomsIn(data))
    .find((r) => r.id === roomId);
  if (live && bumpsUnread(room, message, live.myId)) {
    // A count that hasn't loaded yet will come from the server with this message in it.
    queryClient.setQueryData<number>(unreadQueryKey(roomId), (n) => (n === undefined ? n : n + 1));
  }
  queryClient.setQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] }, (old) =>
    mapRoomPages(old, (rooms) => patchLastMessage(rooms, message)),
  );
  // A list or count read already under way may predate this message and would land over the patches above: start
  // those reads again.
  for (const queryKey of [['chat', 'rooms'], unreadQueryKey(roomId)]) {
    if (queryClient.isFetching({ queryKey }) > 0) queryClient.refetchQueries({ queryKey });
  }
}

/** Pages are newest first, each newest first; the next page continues from the oldest id loaded. */
export function useMessages(roomId: string) {
  const { data, isPending, error, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useInfiniteQuery<
    ChatMessage[],
    DefaultError,
    InfiniteData<ChatMessage[], string | null>,
    string[],
    string | null
  >({
    queryKey: messagesQueryKey(roomId),
    queryFn: ({ pageParam }) => listMessages(roomId, pageParam, PAGE_SIZE),
    initialPageParam: null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? undefined : last[last.length - 1]?.id),
  });

  return {
    pages: data?.pages ?? NO_PAGES,
    isLoading: isPending,
    error,
    hasMore: hasNextPage,
    isLoadingMore: isFetchingNextPage,
    loadMore: fetchNextPage,
    refetch,
  };
}

/** Every send in the room shares this key, so `useSendAttempts` and `withDrafts` see text and file drafts alike. */
export const sendKey = (roomId: string) => ['chat', 'messages', roomId, 'send'];

const toAttempt = (m: { state: { variables: unknown; status: SendAttempt['status'] } }): SendAttempt => ({
  draft: m.state.variables as ChatMessage,
  status: m.state.status,
});

/**
 * Unsent messages live in the mutation cache, not the query cache, so a refetch can't wipe a failed one.
 * Render them with `withDrafts`; on success the server copy goes into the first page.
 * Text only: FILE messages go through Task 10's `useSendFiles`, under the same `sendKey`.
 */
export function useSendMessage(roomId: string) {
  // store
  const myId = useStore((s) => s.userinfo)?.sub ?? '';

  // hooks
  const queryClient = useQueryClient();
  const onFailure = useChatFailure();

  // queries
  const { mutate, mutateAsync } = useMutation<ChatMessage, DefaultError, ChatMessage>({
    mutationKey: sendKey(roomId),
    mutationFn: (draft) => sendMessage(roomId, { type: 'TEXT', contents: draft.contents, metadata: draft.metadata }),
    // shortcut: attempts (small) stay for the session so a failed draft survives leaving the room; prune if sessions run for weeks.
    gcTime: Infinity,
    // A refetch already in flight could land after the send and drop the server copy. Never cancel the first load:
    // a cancelled first fetch reverts to pending with no data and nothing restarts it.
    onMutate: async () => {
      if (queryClient.getQueryData(messagesQueryKey(roomId))) {
        await queryClient.cancelQueries({ queryKey: messagesQueryKey(roomId) });
      }
    },
    onSuccess: (sent) => {
      if (queryClient.getQueryData(messagesQueryKey(roomId))) {
        updateFirstPage(queryClient, roomId, (page) => mergeMessage(page, sent));
      } else {
        // Sent before the first page arrived: that fetch may predate the message, so load again.
        restartFirstLoad(queryClient, messagesQueryKey(roomId));
      }
    },
    // The bubble shows "Not sent"; the alert says why, and a 403 (kicked) reloads the room list.
    onError: (err) => onFailure(err, roomId),
  });

  return {
    /** Resolves once the text went out or failed (never rejects: `onError` above reports it). */
    send: (contents: string, replyTo?: ReplyTo | null): Promise<void> =>
      mutateAsync(optimisticMessage(roomId, myId, contents, randomUUID(), new Date(), replyTo)).then(
        () => undefined,
        () => undefined,
      ),
    /** Retries a failed TEXT draft; a FILE draft is retried by `useSendFiles` (Task 10). */
    retry: (failed: ChatMessage) => {
      if (failed.type === 'FILE') return;
      // Read the live cache, not a render snapshot, so a quick second tap sees the first attempt.
      const attempts = queryClient
        .getMutationCache()
        .findAll({ mutationKey: sendKey(roomId) })
        .map(toAttempt);
      if (isSending(attempts, failed.metadata?.clientId ?? failed.id)) return;
      mutate(retryMessage(failed));
    },
  };
}

/** Every send attempt in this room, oldest first; input for `withDrafts`. */
export function useSendAttempts(roomId: string): SendAttempt[] {
  return useMutationState<SendAttempt>({
    filters: { mutationKey: sendKey(roomId) },
    select: toAttempt,
  });
}

/** Edit/delete failures show an alert; a 403/404 means our copy is stale, so reload it. */
function useEditFailure(roomId: string, text: string) {
  // hooks
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return (err: unknown) => {
    const stale = isForbiddenOrGone(err);
    // Trying again can't work once we are out of the room or the message is gone.
    Alert.alert(stale ? t('chat.notAllowed') : text);
    if (stale) queryClient.invalidateQueries({ queryKey: messagesQueryKey(roomId) });
  };
}

export function useUpdateMessage(roomId: string) {
  // hooks
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const onFailure = useEditFailure(roomId, t('chat.editFailed'));

  // queries
  const { mutate } = useMutation<ChatMessage, DefaultError, { message: ChatMessage; contents: string }>({
    mutationFn: ({ message, contents }) =>
      updateMessage(roomId, message.id, contents, withLink(message.metadata, contents)),
    onSuccess: (updated) => applyServerMessage(queryClient, roomId, updated),
    onError: onFailure,
  });

  return {
    update: (message: ChatMessage, contents: string, { onSuccess }: QueryMutationHandle<ChatMessage> = {}) =>
      mutate({ message, contents }, { onSuccess }),
  };
}

/** The server returns nothing; on success the cached copy is marked deleted. */
export function useDeleteMessage(roomId: string) {
  // hooks
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const onFailure = useEditFailure(roomId, t('chat.deleteFailed'));

  // queries
  const { mutate } = useMutation<null, DefaultError, ChatMessage>({
    mutationFn: (message) => deleteMessage(roomId, message.id),
    onSuccess: (_, message) => applyServerMessage(queryClient, roomId, { ...message, deleted: true }),
    onError: onFailure,
  });

  return { remove: mutate };
}
