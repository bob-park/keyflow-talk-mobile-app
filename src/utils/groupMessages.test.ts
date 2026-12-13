import type { ChatMessage } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupMessages, messageRows, toDaySections } from './groupMessages.ts';

const msg = (id: string, senderId: string, createdDate: string): ChatMessage => ({
  id,
  roomId: 'r1',
  type: 'TEXT',
  senderId,
  contents: id,
  deleted: false,
  attachments: [],
  createdDate,
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
});

const shape = (blocks: ReturnType<typeof groupMessages>) =>
  blocks.map((b) => (b.kind === 'divider' ? `d:${b.day}` : `g:${b.messages.map((m) => m.id).join(',')}`));

void test('same sender within 5 min forms one group', () => {
  const blocks = groupMessages([msg('1', 'a', '2026-11-09T10:00:00'), msg('2', 'a', '2026-11-09T10:04:00')], 'me');
  assert.deepEqual(shape(blocks), ['d:2026-11-09', 'g:1,2']);
});

void test('a gap over 5 min or a sender change starts a new group', () => {
  const blocks = groupMessages(
    [msg('1', 'a', '2026-11-09T10:00:00'), msg('2', 'a', '2026-11-09T10:06:00'), msg('3', 'b', '2026-11-09T10:06:30')],
    'me',
  );
  assert.deepEqual(shape(blocks), ['d:2026-11-09', 'g:1', 'g:2', 'g:3']);
});

void test('crossing midnight adds a divider', () => {
  const blocks = groupMessages([msg('1', 'a', '2026-11-08T23:59:00'), msg('2', 'a', '2026-11-09T00:01:00')], 'me');
  assert.deepEqual(shape(blocks), ['d:2026-11-08', 'g:1', 'd:2026-11-09', 'g:2']);
});

void test('mine follows myId', () => {
  const blocks = groupMessages([msg('1', 'me', '2026-11-09T10:00:00'), msg('2', 'a', '2026-11-09T10:01:00')], 'me');
  const groups = blocks.filter((b) => b.kind === 'group');
  assert.deepEqual(
    groups.map((g) => g.mine),
    [true, false],
  );
});

void test('an invalid date gets its own group and no divider', () => {
  const blocks = groupMessages(
    [msg('1', 'a', '2026-11-09T10:00:00'), msg('2', 'a', 'garbage'), msg('3', 'a', '2026-11-09T10:01:00')],
    'me',
  );
  assert.deepEqual(shape(blocks), ['d:2026-11-09', 'g:1', 'g:2', 'g:3']);
});

void test('toDaySections splits blocks at each divider', () => {
  const blocks = groupMessages(
    [msg('0', 'a', 'garbage'), msg('1', 'a', '2026-11-08T23:59:00'), msg('2', 'b', '2026-11-09T00:01:00')],
    'me',
  );
  const sections = toDaySections(blocks);
  assert.deepEqual(
    sections.map((s) => [s.divider?.day ?? null, s.groups.map((g) => g.messages.map((m) => m.id).join(','))]),
    [
      [null, ['0']],
      ['2026-11-08', ['1']],
      ['2026-11-09', ['2']],
    ],
  );
});

void test('a group always starts at the read marker and carries it', () => {
  const msgs = [msg('1', 'a', '2026-11-09T10:00:00'), msg('2', 'a', '2026-11-09T10:01:00')];
  const marked = groupMessages(msgs, 'me', '2');
  assert.deepEqual(shape(marked), ['d:2026-11-09', 'g:1', 'g:2']);
  const groups = marked.filter((b) => b.kind === 'group');
  assert.equal(groups[0]?.markerBefore, undefined);
  assert.equal(groups[1]?.markerBefore, true);
  assert.deepEqual(shape(groupMessages(msgs, 'me')), ['d:2026-11-09', 'g:1,2']);
});

void test('messageRows puts the read marker above its group and keys groups by clientId', () => {
  const sent = { ...msg('2', 'a', '2026-11-09T10:10:00'), metadata: { clientId: 'c2' } };
  const rows = messageRows(groupMessages([msg('1', 'a', '2026-11-09T10:00:00'), sent], 'me', '2'));
  assert.deepEqual(
    rows.map((r) => `${r.kind}:${r.key}`),
    ['divider:day:2026-11-09', 'group:1', 'marker:marker', 'group:c2'],
  );
});

void test('messageRows keeps a group key when an older page adds messages to its start', () => {
  const newer = [msg('2', 'a', '2026-11-09T10:01:00'), msg('3', 'a', '2026-11-09T10:02:00')];
  const key = (msgs: ChatMessage[]) => messageRows(groupMessages(msgs, 'me')).find((r) => r.kind === 'group')?.key;
  assert.equal(key([msg('1', 'a', '2026-11-09T10:00:00'), ...newer]), key(newer));
});
