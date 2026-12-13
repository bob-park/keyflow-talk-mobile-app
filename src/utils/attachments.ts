import type { Attachment, ChatMessage, LocalFile } from '@/domain/chat/apis/chat.dto';

import { optimisticMessage } from './messages.ts';
import { parseServerDate } from './relativeTime.ts';
import type { ReplyTo } from './reply.ts';

/** A `downloadUrl` lasts 10 minutes; treat it as gone 30s early. */
export const URL_TTL_MS = 9.5 * 60_000;

export function isUrlExpired(fetchedAt: number, now: number): boolean {
  return now - fetchedAt >= URL_TTL_MS;
}

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'avif']);
const VIDEO_EXT = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']);

/** What a file will be, by its extension, before the server has said. The server's own answer wins once it is known. */
export function attachmentTypeOf(name: string): Attachment['type'] {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  return IMAGE_EXT.has(ext) ? 'IMAGE' : VIDEO_EXT.has(ext) ? 'VIDEO' : 'FILE';
}

/** `metadata.files` of a FILE message: how many photos and videos, and how many other files, it will hold. */
export interface FileCounts {
  mediaCount: number;
  fileCount: number;
}

export function fileCounts(names: string[]): FileCounts {
  const mediaCount = names.filter((n) => attachmentTypeOf(n) !== 'FILE').length;
  return { mediaCount, fileCount: names.length - mediaCount };
}

/** No message holds a place for more than this many of a kind, whatever its metadata says. */
export const MAX_FILE_COUNT = 20;

/** Reads `metadata.files`. Another client may have written it, so anything off-shape gives `null`. */
export function parseFileCounts(metadata: unknown): FileCounts | null {
  const raw = (metadata as { files?: unknown } | null)?.files;
  if (typeof raw !== 'object' || raw === null) return null;
  const { mediaCount, fileCount } = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
  if (!ok(mediaCount) || !ok(fileCount)) return null;
  return { mediaCount: Math.min(mediaCount, MAX_FILE_COUNT), fileCount: Math.min(fileCount, MAX_FILE_COUNT) };
}

const FAST_POLL_MS = 2_000;
const SLOW_POLL_MS = 5_000;
const FAST_FOR_MS = 2 * 60_000;
const SLOW_FOR_MS = 30 * 60_000;

/**
 * Places to hold for attachments the metadata promises but `known` doesn't have yet. Counted against the total, so
 * a file the server typed differently than its extension suggested leaves no place behind. `now` is `null` before
 * the attachments are known: the counts are then the best guess at any age. With a time, none once the message is
 * 30 minutes old: an upload cut off midway never fills them.
 */
export function missingSlots(
  msg: ChatMessage,
  known: Attachment[],
  now: number | null,
): { media: number; files: number } {
  const counts = msg.deleted ? null : parseFileCounts(msg.metadata);
  const expired = now !== null && now - parseServerDate(msg.createdDate).getTime() >= SLOW_FOR_MS;
  if (!counts || expired) return { media: 0, files: 0 };
  const split = splitAttachments(known);
  const left = Math.max(counts.mediaCount + counts.fileCount - known.length, 0);
  const media = Math.min(Math.max(counts.mediaCount - split.media.length, 0), left);
  return { media, files: Math.min(Math.max(counts.fileCount - split.files.length, 0), left - media) };
}

/** How long from `now` until `missingSlots` gives up the message's places; 0 once it has. */
export function slotsExpireIn(msg: ChatMessage, now: number): number {
  return Math.max(parseServerDate(msg.createdDate).getTime() + SLOW_FOR_MS - now, 0);
}

/** Fewer attachments than the metadata promises: the rest are still to be registered. */
function isShort(msg: ChatMessage): boolean {
  const counts = parseFileCounts(msg.metadata);
  return counts !== null && msg.attachments.length < counts.mediaCount + counts.fileCount;
}

/** A FILE message whose attachments aren't all registered and uploaded yet. */
export function needsAttachmentPoll(msg: ChatMessage): boolean {
  return (
    msg.type === 'FILE' &&
    (msg.attachments.length === 0 || msg.attachments.some((a) => a.status === 'UPLOADING') || isShort(msg))
  );
}

/**
 * `refetchInterval` for a FILE message's detail, by the message's age: every 2s for its first 2 minutes, then every
 * 5s up to 30 minutes while a file is still uploading or yet to be registered (a big upload), then never. Ages before 0 (clock skew) are new.
 */
export function attachmentPollInterval(msg: ChatMessage, now: number): number | false {
  if (!needsAttachmentPoll(msg)) return false;
  const age = now - parseServerDate(msg.createdDate).getTime();
  if (age < FAST_FOR_MS) return FAST_POLL_MS;
  const uploading = msg.attachments.some((a) => a.status === 'UPLOADING') || isShort(msg);
  return uploading && age < SLOW_FOR_MS ? SLOW_POLL_MS : false;
}

export type UploadProgressMap = Record<string, { sent: number; total: number }>;

/** Progress keys: the attachment id once registered, and `#index` for the sender's draft rows (no ids yet). */
export const progressIndexKey = (index: number) => `#${index}`;

/** The progress for one row: a draft row by its index, a server row only by its attachment id. */
export function progressFor(progress: UploadProgressMap, a: Attachment, index: number, draft: boolean) {
  return draft ? progress[progressIndexKey(index)] : progress[a.id];
}

/** How far one attachment's download is; `total` is `null` when nobody said how big the file is. */
export interface DownloadState {
  received: number;
  total: number | null;
}

/** Downloads in flight, by attachment id. */
export type DownloadMap = Record<string, DownloadState>;

/** A whole percent within 0–100, or `null` without a usable total. */
export function downloadPercent({ received, total }: DownloadState): number | null {
  if (!total) return null;
  return Math.min(100, Math.max(0, Math.round((received / total) * 100)));
}

/** `downloadPercent` for an upload; `null` too while nothing was reported yet. */
export function uploadPercent(progress: { sent: number; total: number } | undefined): number | null {
  return progress ? downloadPercent({ received: progress.sent, total: progress.total }) : null;
}

/** One attachment at most (a zipped folder counts as one); Rust enforces it too (`MAX_FILE_BYTES`). */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024 * 1024;

export function isTooLarge(bytes: number): boolean {
  return bytes > MAX_ATTACHMENT_BYTES;
}

export function splitAttachments(atts: Attachment[]): { media: Attachment[]; files: Attachment[] } {
  const isMedia = (a: Attachment) => a.type === 'IMAGE' || a.type === 'VIDEO';
  return { media: atts.filter(isMedia), files: atts.filter((a) => !isMedia(a)) };
}

/** Grid tiles to draw; `extra` is the `+N` on the 4th. */
export function gridLayout(n: number): { shown: number; extra: number } {
  return { shown: Math.min(n, 4), extra: Math.max(n - 4, 0) };
}

export type BadgeKind = 'pdf' | 'sheet' | 'archive' | 'video' | 'other';

const BADGES: Record<string, { label: string; kind: BadgeKind }> = {
  pdf: { label: 'PDF', kind: 'pdf' },
  xls: { label: 'XLS', kind: 'sheet' },
  xlsx: { label: 'XLS', kind: 'sheet' },
  csv: { label: 'XLS', kind: 'sheet' },
  zip: { label: 'ZIP', kind: 'archive' },
  gz: { label: 'ZIP', kind: 'archive' },
  tgz: { label: 'ZIP', kind: 'archive' },
  rar: { label: 'ZIP', kind: 'archive' },
  '7z': { label: 'ZIP', kind: 'archive' },
};

/** File-row badge by extension: PDF, XLS, ZIP, video, else the extension itself (4 chars at most). */
export function fileBadge(name: string): { label: string; kind: BadgeKind } {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (BADGES[ext]) return BADGES[ext];
  if (VIDEO_EXT.has(ext)) return { label: ext.toUpperCase(), kind: 'video' };
  return { label: ext ? ext.slice(0, 4).toUpperCase() : 'FILE', kind: 'other' };
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** `88 KB`, `2.4 MB`: one decimal under 10, none above. */
// 줄바꿈 없는 공백: 좁은 줄에서 숫자와 단위("MB")가 갈라져 단위만 다음 줄로 내려가지 않게
const NBSP = '\u00a0';

export function formatBytes(n: number): string {
  let v = n;
  let u = 0;
  while (v >= 1024 && u < UNITS.length - 1) {
    v /= 1024;
    u += 1;
  }
  const shown = u === 0 || v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${shown}${NBSP}${UNITS[u]}`;
}

/** A figure space: as wide as a digit under `tabular-nums`, so padding with it keeps a number's width. */
const FIGURE_SPACE = '\u2007';

/**
 * A transfer's amounts for a line that updates many times a second: the done amount in the total's unit and decimals,
 * padded to the total's width, so the text never changes length while the numbers move. One decimal under 10 of a
 * unit above bytes, none otherwise.
 */
export function formatProgress(done: number, total: number): { done: string; total: string } {
  let scale = 1;
  let u = 0;
  while (total / scale >= 1024 && u < UNITS.length - 1) {
    scale *= 1024;
    u += 1;
  }
  const decimals = u > 0 && total / scale < 10 ? 1 : 0;
  const shown = (n: number) => (n / scale).toFixed(decimals);
  const whole = shown(total);
  return {
    done: `${shown(Math.min(done, total)).padStart(whole.length, FIGURE_SPACE)}${NBSP}${UNITS[u]}`,
    total: `${whole}${NBSP}${UNITS[u]}`,
  };
}

/** A whole percent padded to three figures, for the same reason. */
export const padPercent = (percent: number) => String(percent).padStart(3, FIGURE_SPACE);

/** A moving row's numbers (`padPercent`, `formatProgress`), or `null` when the size is unknown. */
export function transferAmounts(
  done: number,
  total: number | null,
): { percent: string; done: string; total: string } | null {
  const percent = downloadPercent({ received: done, total });
  return total && percent !== null ? { percent: padPercent(percent), ...formatProgress(done, total) } : null;
}

export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/** The FILE bubble shown while the upload runs: one uploading item per file, and their counts in `metadata.files`. `localFiles` lets a retry resend it. */
export function optimisticFileMessage(
  roomId: string,
  myId: string,
  files: LocalFile[],
  clientId: string,
  now: Date,
  replyTo?: ReplyTo | null,
): ChatMessage {
  const base = optimisticMessage(roomId, myId, '', clientId, now, replyTo);
  const names = files.map((f) => f.name);
  const attachments = names.map((name, i): Attachment => ({
    id: `tmp-${i}`,
    messageId: base.id,
    message: null,
    type: attachmentTypeOf(name),
    status: 'UPLOADING',
    originalFilename: name,
    fileSize: 0,
    mimeType: '',
    downloadUrl: null,
    createdDate: base.createdDate,
    createdBy: myId,
    lastModifiedDate: null,
    lastModifiedBy: null,
  }));
  const metadata = { ...base.metadata, files: fileCounts(names) };
  return { ...base, type: 'FILE', contents: null, metadata, attachments, localFiles: files };
}

/** Appends `added` to `cur`, skipping paths already there. */
export function mergePaths(cur: string[], added: string[]): string[] {
  return [...cur, ...added.filter((p) => !cur.includes(p))];
}

/**
 * What a FILE message needs once its uploads ran (DESK `send_file_message`): nothing; its `metadata.files` cut to what
 * arrived, so no client keeps a place for a file that won't come; or deleting, when nothing arrived (an empty bubble).
 */
export function uploadOutcome(
  names: string[],
  failedAt: number[],
): { kind: 'ok' } | { kind: 'update'; files: FileCounts } | { kind: 'delete' } {
  if (failedAt.length === 0) return { kind: 'ok' };
  const sent = names.filter((_, i) => !failedAt.includes(i));
  return sent.length === 0 ? { kind: 'delete' } : { kind: 'update', files: fileCounts(sent) };
}

/** Per `clientId`, how its latest FILE send stands: still running, or done with `files` failed (what a retry resends). */
export type UploadStates = Record<string, { pending: true } | { pending: false; files: LocalFile[] }>;

/**
 * Marks the server copies of FILE sends: dimmed while their upload runs, failed (with the files a retry resends) when
 * some files didn't make it. Drafts are left alone (`withDrafts` marked them), and so are deleted messages.
 */
export function markUploads(msgs: ChatMessage[], states: UploadStates): ChatMessage[] {
  if (Object.keys(states).length === 0) return msgs;
  return msgs.map((m) => {
    const state = m.id.startsWith('tmp-') || m.deleted ? undefined : states[m.metadata?.clientId ?? ''];
    if (!state) return m;
    return state.pending ? { ...m, pending: true } : { ...m, failed: true, localFiles: state.files };
  });
}
