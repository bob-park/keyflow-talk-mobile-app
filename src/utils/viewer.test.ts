import type { Attachment } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatDuration, shouldDismiss, viewerMedia } from './viewer.ts';

const att = (id: string, type: Attachment['type'], status: Attachment['status'] = 'COMPLETED'): Attachment => ({
  id,
  messageId: 'm1',
  message: null,
  type,
  status,
  originalFilename: `${id}.bin`,
  fileSize: 1,
  mimeType: 'application/octet-stream',
  downloadUrl: null,
  createdDate: '2026-01-01T00:00:00',
  createdBy: 'u1',
  lastModifiedDate: null,
  lastModifiedBy: null,
});

void test('viewerMedia keeps completed photos and videos in registration order', () => {
  const atts = [att('03', 'VIDEO'), att('01', 'IMAGE'), att('02', 'IMAGE', 'UPLOADING'), att('04', 'FILE')];
  assert.deepEqual(
    viewerMedia(atts).map((a) => a.id),
    ['01', '03'],
  );
});

void test('formatDuration', () => {
  assert.equal(formatDuration(42), '0:42');
  assert.equal(formatDuration(75.6), '1:15');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(Number.NaN), '0:00');
  assert.equal(formatDuration(-5), '0:00');
});

void test('shouldDismiss: far enough or flung down, never up', () => {
  assert.equal(shouldDismiss(130, 0, 800), true);
  assert.equal(shouldDismiss(100, 0, 800), false);
  assert.equal(shouldDismiss(40, 1200, 800), true);
  assert.equal(shouldDismiss(-200, -1500, 800), false);
});
