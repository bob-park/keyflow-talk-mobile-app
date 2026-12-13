import type { ChatMessage } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unreadCount } from './members.ts';
import {
  canDelete,
  canEdit,
  compareMessageId,
  countNewSince,
  firstUnreadId,
  isCatchUp,
  isEdited,
  isForbiddenOrGone,
  isSending,
  lastReadLoaded,
  markReadTarget,
  mergeMessage,
  optimisticMessage,
  restartsFirstLoad,
  retryMessage,
  upsertInPages,
  withDrafts,
  withMessageNulls,
} from './messages.ts';
import { parseServerDate } from './relativeTime.ts';
import { canReply } from './reply.ts';

const msg = (id: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  roomId: 'r1',
  type: 'TEXT',
  senderId: 'a',
  contents: id,
  deleted: false,
  attachments: [],
  createdDate: '2026-11-09T10:00:00',
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
  ...extra,
});

void test('compareMessageId compares as integers', () => {
  assert.ok(compareMessageId('1000', '999') > 0);
  assert.ok(compareMessageId('999', '1000') < 0);
  assert.equal(compareMessageId('42', '42'), 0);
  assert.ok(compareMessageId('9007199254740993', '9007199254740992') > 0);
});

void test('mergeMessage: optimistic then REST then echo', () => {
  const tmp = msg('tmp-1', { metadata: { clientId: 'c1' }, pending: true });
  let list = mergeMessage([msg('400')], tmp);
  assert.deepEqual(
    list.map((m) => m.id),
    ['tmp-1', '400'],
  );
  list = mergeMessage(list, msg('500', { metadata: { clientId: 'c1' } }));
  assert.deepEqual(
    list.map((m) => m.id),
    ['500', '400'],
  );
  list = mergeMessage(list, msg('500', { metadata: { clientId: 'c1' } }));
  assert.deepEqual(
    list.map((m) => m.id),
    ['500', '400'],
  );
});

void test('mergeMessage: echo before REST', () => {
  let list = mergeMessage([], msg('tmp-1', { metadata: { clientId: 'c1' }, pending: true }));
  list = mergeMessage(list, msg('500', { metadata: { clientId: 'c1' } }));
  list = mergeMessage(list, msg('500', { metadata: { clientId: 'c1' } }));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '500');
});

void test('mergeMessage: a deletion replaces the message', () => {
  const list = mergeMessage([msg('500')], msg('500', { deleted: true, contents: null }));
  assert.equal(list.length, 1);
  assert.equal(list[0].deleted, true);
});

void test('mergeMessage: inserts by numeric id, newest first', () => {
  let list = mergeMessage([msg('999')], msg('1000'));
  list = mergeMessage(list, msg('5'));
  assert.deepEqual(
    list.map((m) => m.id),
    ['1000', '999', '5'],
  );
});

void test('optimisticMessage is pending, keyed by clientId, with a parseable date', () => {
  const now = new Date('2026-11-09T01:02:03.456Z');
  const m = optimisticMessage('r1', 'me', 'hi', 'c1', now);
  assert.equal(m.id, 'tmp-c1');
  assert.equal(m.senderId, 'me');
  assert.equal(m.contents, 'hi');
  assert.deepEqual(m.metadata, { clientId: 'c1' });
  assert.equal(m.pending, true);
  assert.equal(parseServerDate(m.createdDate).getTime(), now.getTime());
  // Sorts as newest in the cache.
  assert.equal(mergeMessage([msg('5')], m)[0]?.id, 'tmp-c1');
});

void test('retryMessage keeps id and clientId, clears failed', () => {
  const failed = { ...optimisticMessage('r1', 'me', 'hi', 'c1', new Date()), pending: false, failed: true };
  const r = retryMessage(failed);
  assert.equal(r.id, failed.id);
  assert.deepEqual(r.metadata, { clientId: 'c1' });
  assert.equal(r.pending, true);
  assert.equal(r.failed, false);
});

void test('isEdited only when modified after creation', () => {
  assert.equal(isEdited(msg('1')), false);
  assert.equal(isEdited(msg('1', { lastModifiedDate: '2026-11-09T10:00:00' })), false);
  assert.equal(isEdited(msg('1', { lastModifiedDate: '2026-11-09T10:00:05' })), true);
  assert.equal(isEdited(msg('1', { lastModifiedDate: 'garbage' })), false);
});

void test('withDrafts: pending and failed drafts follow the server messages', () => {
  const a = optimisticMessage('r1', 'me', 'a', 'ca', new Date());
  const b = optimisticMessage('r1', 'me', 'b', 'cb', new Date());
  const out = withDrafts(
    [msg('1'), msg('2')],
    [
      { draft: a, status: 'pending' },
      { draft: b, status: 'error' },
    ],
  );
  assert.deepEqual(
    out.map((m) => [m.id, !!m.pending, !!m.failed]),
    [
      ['1', false, false],
      ['2', false, false],
      ['tmp-ca', true, false],
      ['tmp-cb', false, true],
    ],
  );
});

void test('withDrafts: the latest attempt per clientId wins', () => {
  const a = optimisticMessage('r1', 'me', 'a', 'ca', new Date());
  const retrying = withDrafts(
    [],
    [
      { draft: a, status: 'error' },
      { draft: retryMessage(a), status: 'pending' },
    ],
  );
  assert.deepEqual(
    retrying.map((m) => [m.id, !!m.pending, !!m.failed]),
    [['tmp-ca', true, false]],
  );
  // Resent: the earlier failed attempt no longer shows.
  assert.deepEqual(
    withDrafts(
      [],
      [
        { draft: a, status: 'error' },
        { draft: a, status: 'success' },
      ],
    ),
    [],
  );
});

void test('withDrafts: hidden once the server message with that clientId is present', () => {
  const a = optimisticMessage('r1', 'me', 'a', 'ca', new Date());
  const out = withDrafts([msg('9', { metadata: { clientId: 'ca' } })], [{ draft: a, status: 'error' }]);
  assert.deepEqual(
    out.map((m) => m.id),
    ['9'],
  );
});

void test('isSending: only while the latest attempt for that clientId is pending', () => {
  const a = optimisticMessage('r1', 'me', 'a', 'ca', new Date());
  const b = optimisticMessage('r1', 'me', 'b', 'cb', new Date());
  assert.equal(isSending([{ draft: a, status: 'error' }], 'ca'), false);
  assert.equal(
    isSending(
      [
        { draft: a, status: 'error' },
        { draft: a, status: 'pending' },
      ],
      'ca',
    ),
    true,
  );
  assert.equal(
    isSending(
      [
        { draft: a, status: 'pending' },
        { draft: a, status: 'error' },
      ],
      'ca',
    ),
    false,
  );
  assert.equal(isSending([{ draft: b, status: 'pending' }], 'ca'), false);
  assert.equal(isSending([], 'ca'), false);
});

void test('upsertInPages replaces a message on whichever page holds it', () => {
  const pages = [
    [msg('5'), msg('4')],
    [msg('2'), msg('1')],
  ];
  const edited = msg('2', { contents: 'new' });
  const out = upsertInPages(pages, edited);
  assert.deepEqual(out[1], [edited, msg('1')]);
  assert.equal(out[0], pages[0]);
  assert.equal(out.flat().length, 4);
});

void test('upsertInPages merges an unknown message into the first page', () => {
  const out = upsertInPages([[msg('5')], [msg('2')]], msg('6'));
  assert.deepEqual(
    out.map((p) => p.map((m) => m.id)),
    [['6', '5'], ['2']],
  );
  assert.deepEqual(upsertInPages([], msg('1')), [[msg('1')]]);
});

void test('upsertInPages leaves out an edit or delete echo older than everything loaded', () => {
  const pages = [
    [msg('9'), msg('8')],
    [msg('5'), msg('4')],
  ];
  assert.equal(upsertInPages(pages, msg('2', { contents: 'x', lastModifiedDate: '2026-11-09T11:00:00' })), pages);
  assert.equal(upsertInPages(pages, msg('2', { deleted: true })), pages);
  assert.equal(upsertInPages([[msg('9'), msg('8')]], msg('3', { deleted: true })).flat().length, 2);
});

void test('upsertInPages puts a brand-new message at the top', () => {
  const out = upsertInPages([[msg('9'), msg('8')], [msg('5')]], msg('10'));
  assert.deepEqual(
    out.map((p) => p.map((m) => m.id)),
    [['10', '9', '8'], ['5']],
  );
});

void test('canEdit and canDelete: mine, sent and not deleted; edit only for TEXT', () => {
  assert.equal(canEdit(msg('1'), true), true);
  assert.equal(canDelete(msg('1'), true), true);
  assert.equal(canEdit(msg('1'), false), false);
  assert.equal(canDelete(msg('1'), false), false);
  assert.equal(canEdit(msg('1', { type: 'FILE' }), true), false);
  assert.equal(canDelete(msg('1', { type: 'FILE' }), true), true);
  for (const extra of [{ deleted: true }, { pending: true }, { failed: true }]) {
    assert.equal(canEdit(msg('1', extra), true), false);
    assert.equal(canDelete(msg('1', extra), true), false);
  }
});

void test('isForbiddenOrGone reads the HTTP status from the error response', () => {
  assert.equal(isForbiddenOrGone({ response: { status: 404 } }), true);
  assert.equal(isForbiddenOrGone({ response: { status: 500 } }), false);
  assert.equal(isForbiddenOrGone(new Error('x')), false);
});

void test('markReadTarget: only forward, only focused, never an optimistic id', () => {
  assert.equal(markReadTarget('12', '10', true), '12');
  assert.equal(markReadTarget('12', null, true), '12');
  assert.equal(markReadTarget('12', '10', false), null, 'unfocused');
  assert.equal(markReadTarget('10', '10', true), null, 'already read');
  assert.equal(markReadTarget('9', '10', true), null, 'never backwards');
  assert.equal(markReadTarget('tmp-c1', '10', true), null, 'pending draft');
  assert.equal(markReadTarget(null, '10', true), null, 'empty room');
  // Past 2^53, where Number() would call these equal.
  assert.equal(markReadTarget('1119240219726532801', '1119240219726532800', true), '1119240219726532801');
});

void test('isCatchUp on every arrival at connected, not while staying there', () => {
  assert.equal(isCatchUp('reconnecting', 'connected'), true);
  assert.equal(isCatchUp('connecting', 'connected'), true, 'first connect after the rooms loaded');
  assert.equal(isCatchUp('connected', 'connected'), false);
  assert.equal(isCatchUp('connected', 'reconnecting'), false);
  assert.equal(isCatchUp('reconnecting', 'reconnecting'), false);
});

void test('restartsFirstLoad only while a first fetch (no data yet) is in flight', () => {
  assert.equal(restartsFirstLoad({ data: undefined, fetchStatus: 'fetching' }), true);
  assert.equal(restartsFirstLoad({ data: undefined, fetchStatus: 'idle' }), false);
  assert.equal(restartsFirstLoad({ data: [], fetchStatus: 'fetching' }), false);
  assert.equal(restartsFirstLoad(undefined), false);
});

const by = (id: string, senderId: string) => msg(id, { senderId });

void test('firstUnreadId marks the first message after the last read one', () => {
  const list = [by('1', 'x'), by('2', 'me'), by('3', 'x'), by('4', 'x')];
  assert.equal(firstUnreadId(list, '2', 'me'), '3');
  // Nothing unread.
  assert.equal(firstUnreadId(list, '4', 'me'), null);
  // Never read: no marker.
  assert.equal(firstUnreadId(list, null, 'me'), null);
  // Only my own messages after it.
  assert.equal(firstUnreadId([by('1', 'x'), by('2', 'me')], '1', 'me'), null);
  // The last read message itself is gone.
  assert.equal(firstUnreadId([by('1', 'x'), by('5', 'x')], '3', 'me'), '5');
  // Drafts don't count.
  assert.equal(firstUnreadId([by('1', 'x'), by('tmp-a', 'me')], '1', 'me'), null);
});

void test('lastReadLoaded once the loaded messages reach back to the last read one', () => {
  assert.equal(lastReadLoaded([by('5', 'x'), by('6', 'x')], '5'), true);
  assert.equal(lastReadLoaded([by('5', 'x'), by('6', 'x')], '3'), false);
  assert.equal(lastReadLoaded([], '3'), false);
});

void test('optimisticMessage carries replyTo in metadata only when given', () => {
  const reply = { id: '9', senderId: '7', type: 'TEXT' as const, text: 'hi' };
  const now = new Date();
  assert.deepEqual(optimisticMessage('r1', 'me', 'a', 'c1', now, reply).metadata, { clientId: 'c1', replyTo: reply });
  assert.deepEqual(optimisticMessage('r1', 'me', 'a', 'c1', now).metadata, { clientId: 'c1' });
  assert.deepEqual(optimisticMessage('r1', 'me', 'a', 'c1', now, null).metadata, { clientId: 'c1' });
});

void test('optimisticMessage puts the first link in metadata', () => {
  const m = optimisticMessage('r1', 'me', 'look https://a.com', 'c1', new Date());
  assert.deepEqual(m.metadata, { clientId: 'c1', link: 'https://a.com' });
});

void test('withMessageNulls puts back the null fields the server leaves out', () => {
  const raw = {
    id: '1',
    roomId: 'r1',
    type: 'TEXT',
    deleted: false,
    createdDate: '2026-12-12T10:00:00',
  } as unknown as ChatMessage;
  const m = withMessageNulls(raw);
  assert.equal(m.senderId, null);
  assert.equal(m.contents, null);
  assert.deepEqual(m.attachments, []);
  assert.equal(m.lastModifiedDate, null);
  assert.equal(m.lastModifiedBy, null);
  // A system message stays one: no unread count, no reply.
  assert.equal(unreadCount(m, []), 0);
  assert.equal(canReply(m), false);
  assert.equal(canReply(raw), true);
});

void test('withMessageNulls fills each attachment: messageId from the message, nulls put back', () => {
  const raw = {
    id: '9',
    roomId: 'r1',
    type: 'FILE',
    deleted: false,
    createdDate: '2026-12-12T10:00:00',
    attachments: [
      { id: 'a1', message: { id: '9' }, type: 'FILE', status: 'UPLOADING' },
      { id: 'a2', type: 'IMAGE', status: 'COMPLETED', downloadUrl: 'https://s3/x' },
    ],
  } as unknown as ChatMessage;
  const [a1, a2] = withMessageNulls(raw).attachments;
  assert.equal(a1.messageId, '9');
  assert.equal(a1.downloadUrl, null);
  assert.equal(a1.lastModifiedDate, null);
  assert.equal(a2.messageId, '9');
  assert.equal(a2.message, null);
  assert.equal(a2.downloadUrl, 'https://s3/x');
});

void test('countNewSince counts others’ messages after the anchor', () => {
  const ms = [
    msg('01', { senderId: 'a' }),
    msg('02', { senderId: 'me' }),
    msg('03', { senderId: 'b' }),
    msg('04', { senderId: 'b' }),
  ];
  assert.equal(countNewSince(ms, '01', 'me'), 2);
  assert.equal(countNewSince(ms, '04', 'me'), 0);
  assert.equal(countNewSince(ms, null, 'me'), 0);
});
