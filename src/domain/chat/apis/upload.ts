import type { Attachment, LocalFile } from '@/domain/chat/apis/chat.dto';

/** The requests one file's upload makes; injected so `node --test` can run `uploadFiles` without the app. */
export interface UploadDeps {
  register(file: LocalFile): Promise<{ attachment: Attachment; uploadUrl: string }>;
  /** PUTs the bytes to the presigned URL; rejects on a non-2xx answer. */
  put(uploadUrl: string, file: LocalFile, onProgress: (sent: number, total: number) => void): Promise<void>;
  complete(attachmentId: string): Promise<void>;
  remove(attachmentId: string): Promise<void>;
}

/**
 * Registers, uploads and completes each file in order (DESK `upload.rs`). A failed file doesn't stop the rest: once
 * registered its attachment is deleted, so no client shows it uploading forever, and its name goes in `failed`, its index in `failedAt`.
 */
export async function uploadFiles(
  deps: UploadDeps,
  files: LocalFile[],
  onProgress: (index: number, attachmentId: string, sent: number, total: number) => void,
): Promise<{ failed: string[]; failedAt: number[] }> {
  const failed: string[] = [];
  // Indexes too (DESK `failed_at`): names can repeat.
  const failedAt: number[] = [];
  for (const [index, file] of files.entries()) {
    let attachmentId: string | null = null;
    try {
      const { attachment, uploadUrl } = await deps.register(file);
      attachmentId = attachment.id;
      const id = attachment.id;
      await deps.put(uploadUrl, file, (sent, total) => onProgress(index, id, sent, total));
      await deps.complete(id);
    } catch {
      failed.push(file.name);
      failedAt.push(index);
      if (attachmentId !== null) await deps.remove(attachmentId).catch(() => undefined);
    }
  }
  return { failed, failedAt };
}
