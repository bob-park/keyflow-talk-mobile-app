import type { Attachment, ChatMessage } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canReply, parseReplyTo, replyPreview, replyToOf } from './reply.ts';

const msg = (extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: '9',
  roomId: 'r1',
  type: 'TEXT',
  senderId: '7',
  contents: 'hi',
  deleted: false,
  attachments: [],
  createdDate: '2026-11-09T10:00:00',
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
  ...extra,
});

const att = (type: Attachment['type'], originalFilename: string): Attachment => ({
  id: originalFilename,
  messageId: '9',
  message: null,
  type,
  status: 'COMPLETED',
  originalFilename,
  fileSize: 1,
  mimeType: 'x/y',
  downloadUrl: null,
  createdDate: '2026-11-09T10:00:00',
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
});
const img = () => att('IMAGE', 'p.png');
const file = (name: string) => att('FILE', name);

void test('replyToOf: text keeps the first 200 characters', () => {
  const r = replyToOf(msg({ contents: 'x'.repeat(250) }));
  assert.deepEqual(r, { id: '9', senderId: '7', type: 'TEXT', text: 'x'.repeat(200) });
});

void test('replyToOf: file message counts media and files and names the first file', () => {
  const r = replyToOf(msg({ type: 'FILE', contents: null, attachments: [img(), img(), file('a.pdf'), file('b.zip')] }));
  assert.deepEqual(r, { id: '9', senderId: '7', type: 'FILE', mediaCount: 2, fileCount: 2, fileName: 'a.pdf' });
});

void test('replyToOf: deleted, pending, failed and system messages give null', () => {
  for (const m of [msg({ deleted: true }), msg({ pending: true }), msg({ failed: true }), msg({ senderId: null })]) {
    assert.equal(canReply(m), false);
    assert.equal(replyToOf(m), null);
  }
});

void test('parseReplyTo: round-trips what replyToOf builds', () => {
  const r = replyToOf(msg());
  assert.deepEqual(parseReplyTo({ clientId: 'c', replyTo: r }), r);
});

void test('parseReplyTo: rejects malformed values', () => {
  for (const bad of [
    null,
    'x',
    {},
    { replyTo: null },
    { replyTo: 'x' },
    { replyTo: { id: 9, senderId: '7', type: 'TEXT' } },
    { replyTo: { id: 'abc', senderId: '7', type: 'TEXT' } },
    { replyTo: { id: '9', type: 'TEXT' } },
    { replyTo: { id: '9', senderId: '7', type: 'IMAGE' } },
    { replyTo: { id: '9', senderId: '7', type: 'FILE', mediaCount: '2' } },
    { replyTo: { id: '9', senderId: '7', type: 'FILE', fileCount: -1 } },
  ]) {
    assert.equal(parseReplyTo(bad), null, JSON.stringify(bad));
  }
});

void test('parseReplyTo: cuts an oversized text to 200 and drops unknown keys', () => {
  const r = parseReplyTo({ replyTo: { id: '9', senderId: '7', type: 'TEXT', text: 'x'.repeat(10_000), evil: 1 } });
  assert.equal(r?.text?.length, 200);
  assert.equal('evil' in (r ?? {}), false);
});

void test('replyPreview', () => {
  const base = { id: '9', senderId: '7' };
  assert.deepEqual(replyPreview({ ...base, type: 'TEXT', text: 'hi' }), { kind: 'text', text: 'hi' });
  assert.deepEqual(replyPreview({ ...base, type: 'FILE', mediaCount: 2, fileCount: 0 }), { kind: 'media', count: 2 });
  assert.deepEqual(replyPreview({ ...base, type: 'FILE', mediaCount: 1, fileCount: 3, fileName: 'a.pdf' }), {
    kind: 'file',
    name: 'a.pdf',
    more: 2,
  });
  assert.deepEqual(replyPreview({ ...base, type: 'FILE' }), { kind: 'unknownFile' });
});
