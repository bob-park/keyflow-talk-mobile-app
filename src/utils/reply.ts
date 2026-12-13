import type { ChatMessage } from '@/domain/chat/apis/chat.dto';

/** How much of a quoted text message is copied into the reply. */
export const REPLY_TEXT_MAX = 200;

/**
 * `metadata.replyTo` of a reply: a copy of the original as it was when the reply was sent. The sender's name and
 * labels like "2 photos" are built when shown, so they follow the reader's language and the current name.
 */
export interface ReplyTo {
  id: string;
  senderId: string;
  type: 'TEXT' | 'FILE';
  /** TEXT: the first `REPLY_TEXT_MAX` characters. */
  text?: string;
  /** FILE: photos and videos. */
  mediaCount?: number;
  /** FILE: other files. */
  fileCount?: number;
  /** FILE: the first other file's name. */
  fileName?: string;
}

export type ReplyPreview =
  | { kind: 'text'; text: string }
  | { kind: 'media'; count: number }
  | { kind: 'file'; name: string; more: number }
  | { kind: 'unknownFile' };

/** Not a deleted, unsent or system message. */
export function canReply(m: ChatMessage): boolean {
  return !m.deleted && !m.pending && !m.failed && m.senderId !== null;
}

/** What a reply to `m` stores about it; `null` when `m` can't be replied to. */
export function replyToOf(m: ChatMessage): ReplyTo | null {
  if (!canReply(m) || m.senderId === null) return null;
  const base = { id: m.id, senderId: m.senderId };
  if (m.type === 'TEXT') return { ...base, type: 'TEXT', text: (m.contents ?? '').slice(0, REPLY_TEXT_MAX) };
  const files = m.attachments.filter((a) => a.type === 'FILE');
  const reply: ReplyTo = {
    ...base,
    type: 'FILE',
    mediaCount: m.attachments.length - files.length,
    fileCount: files.length,
  };
  if (files[0]) reply.fileName = files[0].originalFilename;
  return reply;
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/**
 * Reads `metadata.replyTo`. Another client may have written it, so anything off-shape gives `null` (the message
 * then shows as an ordinary one), and only the known fields are kept.
 */
export function parseReplyTo(metadata: unknown): ReplyTo | null {
  if (typeof metadata !== 'object' || metadata === null) return null;
  const raw = (metadata as { replyTo?: unknown }).replyTo;
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, senderId, type, text, mediaCount, fileCount, fileName } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !/^\d+$/.test(id)) return null;
  if (typeof senderId !== 'string' || !senderId) return null;
  if (type !== 'TEXT' && type !== 'FILE') return null;
  for (const count of [mediaCount, fileCount]) if (count !== undefined && !isCount(count)) return null;
  for (const s of [text, fileName]) if (s !== undefined && typeof s !== 'string') return null;

  const reply: ReplyTo = { id, senderId, type };
  if (typeof text === 'string') reply.text = text.slice(0, REPLY_TEXT_MAX);
  if (isCount(mediaCount)) reply.mediaCount = mediaCount;
  if (isCount(fileCount)) reply.fileCount = fileCount;
  if (typeof fileName === 'string') reply.fileName = fileName.slice(0, REPLY_TEXT_MAX);
  return reply;
}

/** What the quote's second line shows; the caller turns it into words. */
export function replyPreview(r: ReplyTo): ReplyPreview {
  if (r.type === 'TEXT') return { kind: 'text', text: r.text ?? '' };
  if (r.fileName) return { kind: 'file', name: r.fileName, more: Math.max((r.fileCount ?? 1) - 1, 0) };
  if (r.mediaCount) return { kind: 'media', count: r.mediaCount };
  return { kind: 'unknownFile' };
}
