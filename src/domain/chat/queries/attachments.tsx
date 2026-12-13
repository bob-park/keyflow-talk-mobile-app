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
  deleteMessage,
  getAttachment,
  getMessage,
  registerAttachment,
  sendMessage,
  updateMessage,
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
import { URL_TTL_MS, attachmentPollInterval, optimisticFileMessage, uploadOutcome } from '@/utils/attachments';
import type { DownloadState, UploadStates } from '@/utils/attachments';
import { isSending, mergeMessage, retryMessage } from '@/utils/messages';
import type { SendAttempt } from '@/utils/messages';
import { parseReplyTo } from '@/utils/reply';
import type { ReplyTo } from '@/utils/reply';
import { createThrottle } from '@/utils/throttle';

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

/**
 * Some files of a FILE message didn't upload. `sent`: the message that kept the rest (its counts cut to them), or
 * none when none arrived and the message was deleted. `files`: what failed, what a retry resends.
 */
export class UploadFailedError extends Error {
  public readonly sent: ChatMessage | undefined;
  public readonly files: LocalFile[];

  public constructor(sent: ChatMessage | undefined, files: LocalFile[]) {
    super('upload failed');
    this.sent = sent;
    this.files = files;
  }
}

/**
 * Sends picked files as one FILE message (DESK `useSendMessage`'s file branch): the draft shows at once, the message
 * goes out, then each file registers, uploads and completes. As DESK `send_file_message`: when some fail, the message
 * keeps the rest with its `metadata.files` cut to them and shows failed; when all fail, it is deleted and the draft
 * shows failed. A retry sends the failed files as a new FILE message. Shares `sendKey` with text sends.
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
      const sent = await sendMessage(roomId, { type: 'FILE', contents: null, metadata: draft.metadata });
      const { failedAt } = await uploadFiles(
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
      const failedFiles = files.filter((_, i) => failedAt.includes(i));
      const outcome = uploadOutcome(
        files.map((f) => f.name),
        failedAt,
      );
      if (outcome.kind === 'delete') {
        // Left behind, it would be an empty bubble for everyone (DESK logs and goes on too).
        await deleteMessage(roomId, sent.id).catch(() => undefined);
        throw new UploadFailedError(undefined, failedFiles);
      }
      if (outcome.kind === 'update') {
        const metadata = { ...sent.metadata, files: outcome.files };
        // Counts not corrected leave places on other clients for 30 minutes at most (`missingSlots`).
        const updated = await updateMessage(roomId, sent.id, null, metadata).catch(() => sent);
        throw new UploadFailedError(updated, failedFiles);
      }
      // Every file is up: the message went out, so a failed read must not show it unsent (a retry would send it twice).
      return getMessage(roomId, sent.id).catch(() => sent);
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
      // Every attachment is COMPLETED now; don't wait for the next poll to show it. Without them (the read failed),
      // the detail loads on its own.
      if (sent.attachments.length > 0) queryClient.setQueryData(messageDetailKey(roomId, sent.id), sent);
    },
    onError: (err) => {
      if (!(err instanceof UploadFailedError)) {
        onFailure(err, roomId);
        return;
      }
      Alert.alert(t('chat.uploadFailed', { names: err.files.map((f) => f.name).join(', ') }));
      // Some arrived: their message replaces the draft (same clientId), and `markUploads` shows it failed. None did:
      // the draft stays, failed.
      if (err.sent) {
        putInFirstPage(err.sent);
        queryClient.invalidateQueries({ queryKey: messageDetailKey(roomId, err.sent.id) }).catch(() => undefined);
      } else {
        // A read meanwhile may hold the deleted message, which would hide the draft (same clientId).
        queryClient.invalidateQueries({ queryKey: messagesQueryKey(roomId) }).catch(() => undefined);
      }
    },
    onSettled: (_data, _err, draft) => clearUpload(draft.metadata?.clientId ?? ''),
  });

  return {
    send: (files: LocalFile[], replyTo?: ReplyTo | null) =>
      mutate(optimisticFileMessage(roomId, myId, files, randomUUID(), new Date(), replyTo)),
    /**
     * A failed draft (nothing arrived) is sent again whole. A message `markUploads` marked failed keeps what arrived;
     * its failed files go out as a new FILE message.
     */
    retry: (failed: ChatMessage) => {
      const clientId = failed.metadata?.clientId ?? failed.id;
      // Read the live cache, not a render snapshot, so a quick second tap sees the first attempt.
      const drafts = queryClient
        .getMutationCache()
        .findAll({ mutationKey: sendKey(roomId) })
        .map((m) => ({ draft: m.state.variables as ChatMessage, status: m.state.status }));
      if (failed.id.startsWith('tmp-')) {
        if (!isSending(drafts, clientId)) mutate(retryMessage(failed));
        return;
      }
      if (drafts.some((a) => a.draft.retryOf === clientId)) return;
      const replyTo = parseReplyTo(failed.metadata);
      const files = failed.localFiles ?? [];
      mutate({ ...optimisticFileMessage(roomId, myId, files, randomUUID(), new Date(), replyTo), retryOf: clientId });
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
      // The latest attempt wins, as in `withDrafts`; a retry's new message takes over its original's failed files.
      delete states[clientId];
      if (a.draft.retryOf) delete states[a.draft.retryOf];
      if (a.draft.type !== 'FILE') continue;
      if (a.status === 'pending') states[clientId] = { pending: true };
      else if (a.error instanceof UploadFailedError && a.error.sent) {
        states[clientId] = { pending: false, files: a.error.files };
      }
    }
    return states;
  }, [attempts]);
}

/** Downloads in flight (until their share sheet closed), by attachment id, with the screen scope that started each. */
const inFlight = new Map<string, { controller: AbortController; scope: string }>();

/** Stops the downloads a screen started; it calls this as it goes away, so no share sheet opens over another screen. */
export function abortDownloads(scope: string) {
  for (const entry of inFlight.values()) if (entry.scope === scope) entry.controller.abort();
}

/**
 * Downloads an attachment into the cache with a fresh URL (they last 10 minutes) and opens the share sheet, where it
 * can be saved or opened in another app. Progress goes to the store's `downloads` (one per attachment, whichever row or
 * screen shows it); `cancel` stops one quietly. `scope` names the screen that starts it, for `abortDownloads`.
 */
export function useShareAttachment(roomId: string, scope: string) {
  // store
  const setDownload = useStore((s) => s.setDownload);

  // hooks
  const { t } = useTranslation();

  // handle
  const download = async (a: Attachment, signal: AbortSignal) => {
    // A fast download reports many times a second: a render at most every 100 ms is enough for the bar.
    const progress = createThrottle<DownloadState>(100, (state) => {
      if (!signal.aborted) setDownload(a.id, state);
    });
    try {
      const fresh = await getAttachment(roomId, a.messageId, a.id);
      if (!fresh.downloadUrl) throw new Error('no download url');
      // A folder per attachment keeps the original name without clashing with another of the same name.
      const dir = new Directory(Paths.cache, 'attachments', a.id);
      dir.create({ idempotent: true, intermediates: true });
      // An abort during `getAttachment` rejects here at once.
      return await File.downloadFileAsync(fresh.downloadUrl, new File(dir, a.originalFilename), {
        idempotent: true,
        signal,
        onProgress: ({ bytesWritten, totalBytes }) =>
          progress.push({ received: bytesWritten, total: totalBytes < 0 ? null : totalBytes }),
      });
    } finally {
      progress.cancel();
      setDownload(a.id, null);
    }
  };

  const share = (a: Attachment) => {
    // One at a time per attachment, until its share sheet closed: the same file is written to one path.
    if (inFlight.has(a.id)) return;
    const controller = new AbortController();
    inFlight.set(a.id, { controller, scope });
    setDownload(a.id, { received: 0, total: null });
    download(a, controller.signal)
      .then((file) => {
        if (controller.signal.aborted) return undefined;
        return Sharing.shareAsync(file.uri, { mimeType: a.mimeType || undefined, dialogTitle: a.originalFilename });
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === 'AbortError')) Alert.alert(t('chat.downloadFailed'));
      })
      .finally(() => inFlight.delete(a.id));
  };

  const cancel = (id: string) => inFlight.get(id)?.controller.abort();

  return { share, cancel };
}
