import type { ChatMember, ChatMessage } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activeMembers,
  addPick,
  applyMemberEvent,
  canKick,
  isAlreadyMember,
  removePick,
  unreadCount,
  withMemberNulls,
} from './members.ts';

const member = (userId: string, owner = false, leftAt: string | null = null) =>
  ({ id: `m-${userId}`, userId, owner, leftAt }) as ChatMember;

void test('activeMembers drops members who left', () => {
  const list = [member('1'), member('2', false, '2026-11-01T00:00:00'), member('3')];
  assert.deepEqual(
    activeMembers(list).map((m) => m.userId),
    ['1', '3'],
  );
});

void test('isAlreadyMember matches only current members', () => {
  // Real ids pass 2^53; ...289 would equal ...288 as a JS number.
  const list = [member('1119212830396428288'), member('1119212830396428290', false, '2026-11-01T00:00:00')];
  assert.equal(isAlreadyMember(list, '1119212830396428288'), true);
  assert.equal(isAlreadyMember(list, '1119212830396428290'), false, 'a member who left can be invited again');
  assert.equal(isAlreadyMember(list, '1119212830396428289'), false);
});

void test('canKick: only the owner, never themselves, never someone who left', () => {
  const owner = member('1', true);
  const other = member('2');
  assert.equal(canKick(owner, other), true);
  assert.equal(canKick(owner, owner), false);
  assert.equal(canKick(other, owner), false);
  assert.equal(canKick(null, other), false);
  assert.equal(canKick(owner, member('3', false, '2026-11-01T00:00:00')), false);
});

void test('addPick appends a user once', () => {
  const a = { id: '1' };
  const b = { id: '2' };
  assert.deepEqual(addPick([], a), [a]);
  assert.deepEqual(addPick([a], b), [a, b]);
  const picks = [a, b];
  assert.equal(addPick(picks, { id: '1' }), picks, 'a duplicate id keeps the same list');
});

void test('removePick drops the user with that id', () => {
  const a = { id: '1' };
  const b = { id: '2' };
  assert.deepEqual(removePick([a, b], '1'), [b]);
  assert.deepEqual(removePick([a, b], '3'), [a, b]);
  assert.deepEqual(removePick([], '1'), []);
});

const full = (extra: Partial<ChatMember> = {}): ChatMember => ({
  id: 'a',
  roomId: 'r1',
  userId: 'u1',
  owner: false,
  muted: false,
  lastReadMessageId: null,
  joinedMessageId: null,
  joinAt: '2026-11-01T00:00:00',
  leftAt: null,
  createdDate: '2026-11-01T00:00:00',
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
  ...extra,
});

void test('applyMemberEvent: replaces the member with the same id', () => {
  const out = applyMemberEvent(
    [full({ id: 'a', lastReadMessageId: '5' }), full({ id: 'b' })],
    full({ id: 'a', lastReadMessageId: '9' }),
  );
  assert.equal(out?.[0]?.lastReadMessageId, '9');
  assert.equal(out?.length, 2);
});

void test('applyMemberEvent: never moves lastReadMessageId backwards', () => {
  const out = applyMemberEvent(
    [full({ id: 'a', lastReadMessageId: '9', muted: false })],
    full({ id: 'a', lastReadMessageId: '5', muted: true }),
  );
  assert.equal(out?.[0]?.lastReadMessageId, '9');
  assert.equal(out?.[0]?.muted, true);
});

void test('applyMemberEvent: compares ids as numbers, not text', () => {
  const out = applyMemberEvent([full({ lastReadMessageId: '9' })], full({ lastReadMessageId: '10' }));
  assert.equal(out?.[0]?.lastReadMessageId, '10');
});

void test('applyMemberEvent: a null incoming lastReadMessageId keeps the current one', () => {
  const out = applyMemberEvent([full({ lastReadMessageId: '9' })], full({ lastReadMessageId: null }));
  assert.equal(out?.[0]?.lastReadMessageId, '9');
});

void test('applyMemberEvent: unknown or departed member asks for a refetch', () => {
  assert.equal(applyMemberEvent([full({ id: 'a' })], full({ id: 'z' })), null);
  assert.equal(applyMemberEvent([full({ id: 'a' })], full({ id: 'a', leftAt: '2026-11-11T10:00:00' })), null);
});

void test('applyMemberEvent: the stored member never keeps a typing flag', () => {
  const out = applyMemberEvent([full()], full({ typing: null }));
  assert.equal('typing' in (out?.[0] ?? {}), false);
});

const msg10: ChatMessage = {
  id: '10',
  roomId: 'r1',
  type: 'TEXT',
  senderId: 'u1',
  contents: 'hi',
  deleted: false,
  attachments: [],
  createdDate: '2026-11-11T10:00:00',
  createdBy: 'bob',
  lastModifiedDate: null,
  lastModifiedBy: null,
};

void test('unreadCount: counts members who have not reached the message, never the sender', () => {
  const members = [
    full({ id: '1', userId: 'u1', lastReadMessageId: null }), // sender: excluded
    full({ id: '2', userId: 'u2', lastReadMessageId: '10' }), // read
    full({ id: '3', userId: 'u3', lastReadMessageId: '12' }), // read
    full({ id: '4', userId: 'u4', lastReadMessageId: '9' }), // unread
    full({ id: '5', userId: 'u5', lastReadMessageId: null }), // unread
  ];
  assert.equal(unreadCount(msg10, members), 2);
});

void test('unreadCount: skips members who left or joined after the message', () => {
  const members = [
    full({ id: '2', userId: 'u2', lastReadMessageId: null, leftAt: '2026-11-11T09:00:00' }),
    full({ id: '3', userId: 'u3', lastReadMessageId: null, joinAt: '2026-11-11T10:00:01' }),
  ];
  assert.equal(unreadCount(msg10, members), 0);
});

void test('unreadCount: 0 for deleted, system, pending, failed, or when members are not loaded', () => {
  const members = [full({ id: '2', userId: 'u2', lastReadMessageId: null })];
  assert.equal(unreadCount(msg10, members), 1);
  for (const m of [
    { ...msg10, deleted: true },
    { ...msg10, senderId: null },
    { ...msg10, pending: true },
    { ...msg10, failed: true },
  ]) {
    assert.equal(unreadCount(m, members), 0);
  }
  assert.equal(unreadCount(msg10, undefined), 0);
});

void test('unreadCount: everyone read gives 0', () => {
  assert.equal(unreadCount(msg10, [full({ id: '2', userId: 'u2', lastReadMessageId: '10' })]), 0);
});

void test('withMemberNulls puts back the null fields the server leaves out', () => {
  const raw = { id: 'm1', userId: 'u1' } as unknown as ChatMember;
  const m = withMemberNulls(raw);
  assert.equal(m.leftAt, null);
  assert.equal(m.lastReadMessageId, null);
  assert.equal(m.joinedMessageId, null);
  assert.deepEqual(activeMembers([raw]), []);
  assert.deepEqual(
    activeMembers([m]).map((x) => x.id),
    ['m1'],
  );
});
