import { useMemo } from 'react';

import { Alert } from 'react-native';

import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DefaultError, InfiniteData } from '@tanstack/react-query';

import {
  completeAttachment,
  deleteAttachment,
  getAttachment,
  getMessage,
  registerAttachment,
  sendMessage,
} from '@/domain/chat/apis/chat';
import type { Attachment, ChatMessage, LocalFile } from '@/domain/chat/apis/chat.dto';
import { uploadFiles } from '@/domain/chat/apis/upload';
import { useChatFailure } from '@/domain/chat/queries/members';
import {
  applyServerMessage,
  messageDetailKey,
  messagesQueryKey,
  restartFirstLoad,
  sendKey,
} from '@/domain/chat/queries/messages';
import { useStore } from '@/shared/store/rootStore';
import { URL_TTL_MS, attachmentPollInterval, optimisticFileMessage } from '@/utils/attachments';
import type { UploadStates } from '@/utils/attachments';
import { isSending, mergeMessage, retryMessage } from '@/utils/messages';
import type { SendAttempt } from '@/utils/messages';
import type { ReplyTo } from '@/utils/reply';

import { useTranslation } from 'react-i18next';

/**
 * The FILE message's attachments: every FILE message is fetched on its own. Polls while any is missing or uploading
 * (`attachmentPollInterval`). `fetchedAt` dates the download URLs. Each result also updates the room's message list.
 */
export function useMessageDetail(roomId: string, messageId: string, enabled: boolean) {
  // hooks
  const queryClient = useQueryClient();

  // queries
  const { data, dataUpdatedAt, refetch } = useQuery<ChatMessage>({
    queryKey: messageDetailKey(roomId, messageId),
    queryFn: async () => {
      const message = await getMessage(roomId, messageId);
      applyServerMessage(queryClient, roomId, message);
      return message;
    },
    enabled,
    staleTime: URL_TTL_MS,
    refetchInterval: (q) => (q.state.data ? attachmentPollInterval(q.state.data, Date.now()) : false),
  });

  return { message: data, fetchedAt: dataUpdatedAt, refetch };
}

/** The bytes go straight to S3: a presigned URL carries its own signature, so no bearer token. */
async function putFile(uploadUrl: string, file: LocalFile, onProgress: (sent: number, total: number) => void) {
  const local = new File(file.uri);
  // iOS throws a native exception (the app dies) for a file it can't read: fail this one file instead.
  if (!local.exists) throw new Error('file is gone');
  const res = await local.upload(uploadUrl, {
    httpMethod: 'PUT',
    // The JS side can't finish a background transfer after a relaunch (`complete` would never run).
    sessionType: 'foreground',
    uploadType: UploadType.BINARY_CONTENT,
    headers: { 'Content-Type': file.mimeType },
    onProgress: ({ bytesSent, totalBytes }) => onProgress(bytesSent, totalBytes),
  });
  // The body of an S3 error can echo the signed request, so it isn't read.
  if (res.status < 200 || res.status >= 300) throw new Error(`upload rejected: ${res.status}`);
}

/** Some files of a FILE message didn't upload. The message itself went out: `message` is its server copy. */
export class UploadFailedError extends Error {
  public readonly sent: ChatMessage;
  /** The files that failed: what a retry resends. */
  public readonly files: LocalFile[];

  public constructor(sent: ChatMessage, files: LocalFile[]) {
    super('upload failed');
    this.sent = sent;
    this.files = files;
  }
}

/**
 * Sends picked files as one FILE message (DESK `useSendMessage`'s file branch): the draft shows at once, the message
 * goes out, then each file registers, uploads and completes. Files that fail are deleted from it and the message is
 * shown failed; a retry uploads only those into the same message. Shares `sendKey` with text sends.
 */
export function useSendFiles(roomId: string) {
  // store
  const myId = useStore((s) => s.userinfo)?.sub ?? '';
  const setUploadProgress = useStore((s) => s.setUploadProgress);
  const clearUpload = useStore((s) => s.clearUpload);

  // hooks
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const onFailure = useChatFailure();

  const putInFirstPage = (sent: ChatMessage) => {
    if (queryClient.getQueryData(messagesQueryKey(roomId))) {
      queryClient.setQueryData<InfiniteData<ChatMessage[], string | null>>(
        messagesQueryKey(roomId),
        (old) => old && { ...old, pages: [mergeMessage(old.pages[0] ?? [], sent), ...old.pages.slice(1)] },
      );
    } else {
      // Sent before the first page arrived: that fetch may predate the message, so load again.
      restartFirstLoad(queryClient, messagesQueryKey(roomId));
    }
  };

  // queries
  const { mutate } = useMutation<ChatMessage, DefaultError, ChatMessage>({
    mutationKey: sendKey(roomId),
    mutationFn: async (draft) => {
      const clientId = draft.metadata?.clientId ?? '';
      const files = draft.localFiles ?? [];
      // A retry after some files failed goes into the message that already went out.
      const sent = draft.id.startsWith('tmp-')
        ? await sendMessage(roomId, { type: 'FILE', contents: null, metadata: draft.metadata })
        : draft;
      const { failed } = await uploadFiles(
        {
          register: (f) =>
            registerAttachment(roomId, sent.id, { originalFilename: f.name, fileSize: f.size, mimeType: f.mimeType }),
          put: putFile,
          complete: (id) => completeAttachment(roomId, sent.id, id).then(() => undefined),
          remove: (id) => deleteAttachment(roomId, sent.id, id).then(() => undefined),
        },
        files,
        (attachmentIndex, attachmentId, sentBytes, total) =>
          setUploadProgress({ clientId, attachmentIndex, attachmentId, sent: sentBytes, total }),
      );
      // shortcut: failed files are matched by name, so two picked files with one name both retry; fine for picks.
      if (failed.length > 0)
        throw new UploadFailedError(
          sent,
          files.filter((f) => failed.includes(f.name)),
        );
      return getMessage(roomId, sent.id);
    },
    // shortcut: attempts (small) stay for the session so a failed draft survives leaving the room; prune if sessions run for weeks.
    gcTime: Infinity,
    onMutate: async () => {
      if (queryClient.getQueryData(messagesQueryKey(roomId))) {
        await queryClient.cancelQueries({ queryKey: messagesQueryKey(roomId) });
      }
    },
    onSuccess: (sent) => {
      putInFirstPage(sent);
      // Every attachment is COMPLETED now; don't wait for the next poll to show it.
      queryClient.setQueryData(messageDetailKey(roomId, sent.id), sent);
    },
    onError: (err, draft) => {
      if (!(err instanceof UploadFailedError)) {
        onFailure(err, roomId);
        return;
      }
      Alert.alert(t('chat.uploadFailed', { names: err.files.map((f) => f.name).join(', ') }));
      // The server copy replaces the draft (same clientId) and `markUploads` shows it failed. A retry's draft already
      // is that copy (with client-only flags), so it isn't put back.
      if (draft.id.startsWith('tmp-')) putInFirstPage(err.sent);
      queryClient.invalidateQueries({ queryKey: messageDetailKey(roomId, err.sent.id) }).catch(() => undefined);
    },
    onSettled: (_data, _err, draft) => clearUpload(draft.metadata?.clientId ?? ''),
  });

  return {
    send: (files: LocalFile[], replyTo?: ReplyTo | null) =>
      mutate(optimisticFileMessage(roomId, myId, files, randomUUID(), new Date(), replyTo)),
    /** Resends a failed FILE draft, or only the failed files of a server copy `markUploads` marked. */
    retry: (failed: ChatMessage) => {
      // Read the live cache, not a render snapshot, so a quick second tap sees the first attempt.
      const attempts = queryClient
        .getMutationCache()
        .findAll({ mutationKey: sendKey(roomId) })
        .map((m) => ({ draft: m.state.variables as ChatMessage, status: m.state.status }));
      if (isSending(attempts, failed.metadata?.clientId ?? failed.id)) return;
      mutate(retryMessage(failed));
    },
  };
}

/** Per `clientId`, the latest FILE send's state, for `markUploads`. */
export function useUploadStates(roomId: string): UploadStates {
  const attempts = useMutationState<SendAttempt & { error: unknown }>({
    filters: { mutationKey: sendKey(roomId) },
    select: (m) => ({
      draft: m.state.variables as ChatMessage,
      status: m.state.status as SendAttempt['status'],
      error: m.state.error,
    }),
  });

  return useMemo(() => {
    const states: UploadStates = {};
    for (const a of attempts) {
      const clientId = a.draft.metadata?.clientId;
      if (!clientId) continue;
      // The latest attempt wins, as in `withDrafts`.
      delete states[clientId];
      if (a.draft.type !== 'FILE') continue;
      if (a.status === 'pending') states[clientId] = { pending: true };
      else if (a.error instanceof UploadFailedError) states[clientId] = { pending: false, files: a.error.files };
    }
    return states;
  }, [attempts]);
}

/**
 * Downloads an attachment into the cache with a fresh URL (they last 10 minutes) and opens the share sheet, where it
 * can be saved or opened in another app.
 */
export function useShareAttachment(roomId: string) {
  // hooks
  const { t } = useTranslation();

  // queries
  const { mutate, isPending, variables } = useMutation<void, DefaultError, Attachment>({
    mutationFn: async (a) => {
      const fresh = await getAttachment(roomId, a.messageId, a.id);
      if (!fresh.downloadUrl) throw new Error('no download url');
      // A folder per attachment keeps the original name without clashing with another of the same name.
      const dir = new Directory(Paths.cache, 'attachments', a.id);
      dir.create({ idempotent: true, intermediates: true });
      const file = await File.downloadFileAsync(fresh.downloadUrl, new File(dir, a.originalFilename), {
        idempotent: true,
      });
      await Sharing.shareAsync(file.uri, { mimeType: a.mimeType || undefined, dialogTitle: a.originalFilename });
    },
    onError: () => Alert.alert(t('chat.downloadFailed')),
  });

  return { share: mutate, sharingId: isPending ? variables?.id : undefined };
}
