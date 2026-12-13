import type { Attachment, ChatMessage, LocalFile } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  attachmentPollInterval,
  attachmentTypeOf,
  baseName,
  downloadPercent,
  fileBadge,
  fileCounts,
  formatBytes,
  formatProgress,
  gridLayout,
  isTooLarge,
  isUrlExpired,
  markUploads,
  missingSlots,
  needsAttachmentPoll,
  optimisticFileMessage,
  padPercent,
  parseFileCounts,
  progressFor,
  slotsExpireIn,
  splitAttachments,
  transferAmounts,
  uploadOutcome,
  uploadPercent,
} from './attachments.ts';
import { toServerDate } from './relativeTime.ts';

const att = (id: string, extra: Partial<Attachment> = {}): Attachment => ({
  id,
  messageId: 'm1',
  message: null,
  type: 'FILE',
  status: 'COMPLETED',
  originalFilename: `${id}.bin`,
  fileSize: 1,
  mimeType: 'application/octet-stream',
  downloadUrl: 'https://x',
  createdDate: '2026-11-09T10:00:00',
  createdBy: 'a',
  lastModifiedDate: null,
  lastModifiedBy: null,
  ...extra,
});

const msg = (extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: '1',
  roomId: 'r1',
  type: 'FILE',
  senderId: 'a',
  contents: null,
  deleted: false,
  attachments: [],
  createdDate: '2026-11-09T10:00:00',
  createdBy: 'a',
  lastModifiedDate: null,
  lastModifiedBy: null,
  ...extra,
});

void test('isUrlExpired: at or past 9.5 minutes', () => {
  assert.equal(isUrlExpired(0, 9.5 * 60_000), true);
  assert.equal(isUrlExpired(0, 9 * 60_000), false);
});

void test('needsAttachmentPoll: FILE with none or any uploading', () => {
  assert.equal(needsAttachmentPoll(msg({ type: 'TEXT' })), false);
  assert.equal(needsAttachmentPoll(msg({ attachments: [] })), true);
  assert.equal(needsAttachmentPoll(msg({ attachments: [att('a'), att('b', { status: 'UPLOADING' })] })), true);
  assert.equal(needsAttachmentPoll(msg({ attachments: [att('a'), att('b')] })), false);
});

void test('splitAttachments: images and videos are media, the rest files', () => {
  const img = att('i', { type: 'IMAGE' });
  const vid = att('v', { type: 'VIDEO' });
  const doc = att('d');
  assert.deepEqual(splitAttachments([img, doc, vid]), { media: [img, vid], files: [doc] });
});

void test('gridLayout: up to 4 tiles, the rest counted on the 4th', () => {
  assert.deepEqual(gridLayout(1), { shown: 1, extra: 0 });
  assert.deepEqual(gridLayout(4), { shown: 4, extra: 0 });
  assert.deepEqual(gridLayout(7), { shown: 4, extra: 3 });
});

void test('fileBadge: by extension', () => {
  assert.deepEqual(fileBadge('Roadmap.PDF'), { label: 'PDF', kind: 'pdf' });
  assert.deepEqual(fileBadge('list.xlsx'), { label: 'XLS', kind: 'sheet' });
  assert.deepEqual(fileBadge('a.csv'), { label: 'XLS', kind: 'sheet' });
  assert.deepEqual(fileBadge('a.tar.gz'), { label: 'ZIP', kind: 'archive' });
  assert.deepEqual(fileBadge('clip.mp4'), { label: 'MP4', kind: 'video' });
  assert.deepEqual(fileBadge('notes.markdown'), { label: 'MARK', kind: 'other' });
  assert.deepEqual(fileBadge('README'), { label: 'FILE', kind: 'other' });
});

void test('formatBytes: B, KB, MB, GB', () => {
  assert.equal(formatBytes(0), '0\u00a0B');
  assert.equal(formatBytes(900), '900\u00a0B');
  assert.equal(formatBytes(88 * 1024), '88\u00a0KB');
  assert.equal(formatBytes(2.4 * 1024 * 1024), '2.4\u00a0MB');
  assert.equal(formatBytes(3 * 1024 ** 3), '3\u00a0GB');
});

const MB = 1024 * 1024;
const FIG = '\u2007';

void test("formatProgress: the done amount takes the total's unit and decimals", () => {
  assert.deepEqual(formatProgress(1.25 * MB, 3.2 * MB), { done: '1.3\u00a0MB', total: '3.2\u00a0MB' });
  assert.deepEqual(formatProgress(0, 3.2 * MB), { done: '0.0\u00a0MB', total: '3.2\u00a0MB' });
  assert.deepEqual(formatProgress(45 * MB, 45 * MB), { done: '45\u00a0MB', total: '45\u00a0MB' });
});

void test("formatProgress: the done amount is padded to the total's width, so it never changes length", () => {
  assert.deepEqual(formatProgress(500 * 1024, 45 * MB), { done: `${FIG}0\u00a0MB`, total: '45\u00a0MB' });
  assert.deepEqual(formatProgress(5, 900), { done: `${FIG}${FIG}5\u00a0B`, total: '900\u00a0B' });
  const total = 1.5 * 1024 ** 3;
  const lengths = new Set([0, 0.01, 0.3, 0.5, 0.999, 1].map((f) => formatProgress(f * total, total).done.length));
  assert.deepEqual([...lengths], [formatProgress(total, total).total.length]);
});

void test('formatProgress: more than the total reads as the total', () => {
  assert.equal(formatProgress(50 * MB, 45 * MB).done, '45\u00a0MB');
});

void test('padPercent: three figures wide', () => {
  assert.equal(padPercent(5), `${FIG}${FIG}5`);
  assert.equal(padPercent(42), `${FIG}42`);
  assert.equal(padPercent(100), '100');
});

void test('transferAmounts: a padded percent and amounts, or null without a usable total', () => {
  assert.deepEqual(transferAmounts(1.25 * MB, 3.2 * MB), {
    percent: `${FIG}39`,
    done: '1.3\u00a0MB',
    total: '3.2\u00a0MB',
  });
  assert.deepEqual(transferAmounts(50 * MB, 45 * MB), { percent: '100', done: '45\u00a0MB', total: '45\u00a0MB' });
  assert.equal(transferAmounts(10, null), null);
  assert.equal(transferAmounts(10, 0), null);
});

void test('baseName: either separator', () => {
  assert.equal(baseName('/Users/me/a b.png'), 'a b.png');
  assert.equal(baseName('C:\\docs\\r.pdf'), 'r.pdf');
});

const file = (name: string): LocalFile => ({ uri: `file:///x/${name}`, name, size: 1, mimeType: '' });

void test('optimisticFileMessage: uploading rows named after the files', () => {
  const files = [file('a.png'), file('b.pdf')];
  const m = optimisticFileMessage('r1', 'me', files, 'c1', new Date(2026, 10, 9, 10, 0, 0));
  assert.equal(m.type, 'FILE');
  assert.equal(m.id, 'tmp-c1');
  assert.equal(m.pending, true);
  assert.deepEqual(m.metadata, { clientId: 'c1', files: { mediaCount: 1, fileCount: 1 } });
  assert.deepEqual(m.localFiles, files);
  assert.deepEqual(
    m.attachments.map((a) => [a.id, a.originalFilename, a.status]),
    [
      ['tmp-0', 'a.png', 'UPLOADING'],
      ['tmp-1', 'b.pdf', 'UPLOADING'],
    ],
  );
});

void test('attachmentPollInterval: 2s for 2 min, then 5s while uploading up to 30 min', () => {
  const t0 = new Date(2026, 10, 9, 10, 0, 0);
  const at = (min: number) => t0.getTime() + min * 60_000;
  const created = toServerDate(t0);
  const empty = msg({ createdDate: created });
  const uploading = msg({ createdDate: created, attachments: [att('a', { status: 'UPLOADING' })] });
  const done = msg({ createdDate: created, attachments: [att('a')] });

  assert.equal(attachmentPollInterval(done, at(0)), false);
  assert.equal(attachmentPollInterval(msg({ type: 'TEXT', createdDate: created }), at(0)), false);
  assert.equal(attachmentPollInterval(empty, at(1)), 2000);
  assert.equal(attachmentPollInterval(empty, at(-1)), 2000);
  assert.equal(attachmentPollInterval(empty, at(3)), false);
  assert.equal(attachmentPollInterval(uploading, at(1.9)), 2000);
  assert.equal(attachmentPollInterval(uploading, at(2)), 5000);
  assert.equal(attachmentPollInterval(uploading, at(29)), 5000);
  assert.equal(attachmentPollInterval(uploading, at(30)), false);
});

void test('progressFor: draft rows by index, server rows by attachment id', () => {
  const progress = { '#0': { sent: 1, total: 4 }, '900': { sent: 2, total: 4 } };
  assert.deepEqual(progressFor(progress, att('tmp-0'), 0, true), { sent: 1, total: 4 });
  assert.deepEqual(progressFor(progress, att('900'), 1, false), { sent: 2, total: 4 });
  // A server row never borrows another file's progress by position.
  assert.equal(progressFor(progress, att('901'), 0, false), undefined);
});

void test('optimisticFileMessage carries replyTo in metadata only when given', () => {
  const reply = { id: '9', senderId: '7', type: 'TEXT' as const, text: 'hi' };
  const now = new Date();
  assert.deepEqual(optimisticFileMessage('r1', 'me', [file('a.png')], 'c1', now, reply).metadata, {
    clientId: 'c1',
    replyTo: reply,
    files: { mediaCount: 1, fileCount: 0 },
  });
  assert.deepEqual(optimisticFileMessage('r1', 'me', [file('a.png')], 'c1', now).metadata, {
    clientId: 'c1',
    files: { mediaCount: 1, fileCount: 0 },
  });
});

void test('isTooLarge is strict above 4 GB', () => {
  assert.equal(isTooLarge(4 * 1024 ** 3), false);
  assert.equal(isTooLarge(4 * 1024 ** 3 + 1), true);
});

void test('attachmentTypeOf goes by extension', () => {
  assert.equal(attachmentTypeOf('a.PNG'), 'IMAGE');
  assert.equal(attachmentTypeOf('clip.mov'), 'VIDEO');
  assert.equal(attachmentTypeOf('doc.pdf'), 'FILE');
  assert.equal(attachmentTypeOf('noext'), 'FILE');
});

void test('fileCounts splits media from files', () => {
  assert.deepEqual(fileCounts(['a.png', 'b.mp4', 'c.pdf']), { mediaCount: 2, fileCount: 1 });
});

void test('optimisticFileMessage types its rows by extension', () => {
  const m = optimisticFileMessage('r1', 'me', [file('a.png'), file('b.pdf')], 'c1', new Date());
  assert.deepEqual(
    m.attachments.map((a) => a.type),
    ['IMAGE', 'FILE'],
  );
});

void test('parseFileCounts rejects off-shape values and clamps huge ones', () => {
  assert.deepEqual(parseFileCounts({ files: { mediaCount: 2, fileCount: 0 } }), { mediaCount: 2, fileCount: 0 });
  assert.deepEqual(parseFileCounts({ files: { mediaCount: 1e9, fileCount: 3 } }), { mediaCount: 20, fileCount: 3 });
  const bad = [
    null,
    {},
    { files: null },
    { files: { mediaCount: -1, fileCount: 0 } },
    { files: { mediaCount: 1.5, fileCount: 0 } },
    { files: { mediaCount: '2', fileCount: 0 } },
    { files: { mediaCount: 2 } },
  ];
  for (const metadata of bad) assert.equal(parseFileCounts(metadata), null);
});

const T0 = new Date(2026, 10, 9, 10, 0, 0);
const promised = (mediaCount: number, fileCount: number, extra: Partial<ChatMessage> = {}) =>
  msg({ createdDate: toServerDate(T0), metadata: { files: { mediaCount, fileCount } }, ...extra });

void test('missingSlots: what the metadata promises minus what is known', () => {
  const m = promised(3, 1);
  assert.deepEqual(missingSlots(m, [], T0.getTime()), { media: 3, files: 1 });
  const known = [att('a', { type: 'IMAGE' }), att('b')];
  assert.deepEqual(missingSlots(m, known, T0.getTime()), { media: 2, files: 0 });
});

void test('missingSlots: none without counts, when deleted, or after 30 minutes', () => {
  const none = { media: 0, files: 0 };
  assert.deepEqual(missingSlots(msg({ createdDate: toServerDate(T0) }), [], T0.getTime()), none);
  assert.deepEqual(missingSlots(promised(2, 0, { deleted: true }), [], T0.getTime()), none);
  assert.deepEqual(missingSlots(promised(2, 0), [], T0.getTime() + 30 * 60_000), none);
});

void test('polling goes on while attachments the metadata promises are missing', () => {
  const at = (min: number) => T0.getTime() + min * 60_000;
  const m = promised(2, 0, { attachments: [att('a', { type: 'IMAGE' })] });
  assert.equal(needsAttachmentPoll(m), true);
  assert.equal(attachmentPollInterval(m, at(1)), 2000);
  assert.equal(attachmentPollInterval(m, at(3)), 5000);
  assert.equal(attachmentPollInterval(m, at(31)), false);
  assert.equal(attachmentPollInterval(promised(1, 0, { attachments: [att('a', { type: 'IMAGE' })] }), at(1)), false);
});

void test('gridLayout: more than four tiles show four and count the rest', () => {
  assert.deepEqual(gridLayout(6), { shown: 4, extra: 2 });
});

void test('a kind the server typed differently leaves no slot once every attachment is in', () => {
  // Promised as a plain file (`logo.svg`), registered by the server as an image.
  const m = promised(0, 1, { attachments: [att('a', { type: 'IMAGE' })] });
  assert.deepEqual(missingSlots(m, m.attachments, T0.getTime()), { media: 0, files: 0 });
  assert.equal(needsAttachmentPoll(m), false);
  // Still one to come: one slot, not one per kind.
  const two = promised(2, 0, { attachments: [att('a')] });
  assert.deepEqual(missingSlots(two, two.attachments, T0.getTime()), { media: 1, files: 0 });
});

void test('missingSlots: before the attachments are known the counts hold at any age', () => {
  const old = T0.getTime() + 24 * 60 * 60_000;
  assert.deepEqual(missingSlots(promised(2, 1), [], null), { media: 2, files: 1 });
  assert.deepEqual(missingSlots(promised(2, 1), [], old), { media: 0, files: 0 });
});

void test('slotsExpireIn: time left until held places are given up, never negative', () => {
  const m = promised(1, 0);
  assert.equal(slotsExpireIn(m, T0.getTime()), 30 * 60_000);
  assert.equal(slotsExpireIn(m, T0.getTime() + 29 * 60_000), 60_000);
  assert.equal(slotsExpireIn(m, T0.getTime() + 31 * 60_000), 0);
});

void test('downloadPercent is a whole 0–100, or null without a usable total', () => {
  assert.equal(downloadPercent({ received: 0, total: 200 }), 0);
  assert.equal(downloadPercent({ received: 84, total: 200 }), 42);
  assert.equal(downloadPercent({ received: 300, total: 200 }), 100);
  assert.equal(downloadPercent({ received: 10, total: null }), null);
  assert.equal(downloadPercent({ received: 10, total: 0 }), null);
});

void test('uploadPercent is a whole 0–100, or null without progress or a usable total', () => {
  assert.equal(uploadPercent({ sent: 0, total: 200 }), 0);
  assert.equal(uploadPercent({ sent: 84, total: 200 }), 42);
  assert.equal(uploadPercent({ sent: 300, total: 200 }), 100);
  assert.equal(uploadPercent({ sent: 0, total: 0 }), null);
  assert.equal(uploadPercent(undefined), null);
});

test('markUploads: server copies of running or partly failed FILE sends; drafts and others untouched', () => {
  const failedFiles = [file('b.pdf')];
  const running = msg({ id: '10', metadata: { clientId: 'c1' } });
  const partial = msg({ id: '11', metadata: { clientId: 'c2' } });
  const draft = msg({ id: 'tmp-c2', metadata: { clientId: 'c2' }, failed: true });
  const deleted = msg({ id: '12', metadata: { clientId: 'c2' }, deleted: true });
  const other = msg({ id: '13', metadata: { clientId: 'c3' } });
  const out = markUploads([running, partial, draft, deleted, other], {
    c1: { pending: true },
    c2: { pending: false, files: failedFiles },
  });
  assert.equal(out[0].pending, true);
  assert.equal(out[1].failed, true);
  assert.deepEqual(out[1].localFiles, failedFiles);
  assert.equal(out[2], draft);
  assert.equal(out[3], deleted);
  assert.equal(out[4], other);
  const list = [running];
  assert.equal(markUploads(list, {}), list);
});

test('uploadOutcome: ok, update with the counts of what arrived, or delete when nothing did (DESK upload.rs)', () => {
  const names = ['a.png', 'b.pdf', 'c.mp4'];
  assert.deepEqual(uploadOutcome(names, []), { kind: 'ok' });
  assert.deepEqual(uploadOutcome(names, [1]), { kind: 'update', files: { mediaCount: 2, fileCount: 0 } });
  assert.deepEqual(uploadOutcome(names, [0, 2]), { kind: 'update', files: { mediaCount: 0, fileCount: 1 } });
  assert.deepEqual(uploadOutcome(names, [0, 1, 2]), { kind: 'delete' });
});
