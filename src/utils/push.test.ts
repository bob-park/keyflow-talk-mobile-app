import assert from 'node:assert/strict';
import { test } from 'node:test';

import { iconBadgeCount, pushRoomId } from './push.ts';

void test('iconBadgeCount: caps at 300, floors at 0', () => {
  assert.equal(iconBadgeCount(0), 0);
  assert.equal(iconBadgeCount(12), 12);
  assert.equal(iconBadgeCount(300), 300);
  assert.equal(iconBadgeCount(301), 300);
  assert.equal(iconBadgeCount(-3), 0);
  assert.equal(iconBadgeCount(undefined), 0);
  assert.equal(iconBadgeCount(Number.NaN), 0);
});

void test('pushRoomId: only /chats/{roomId}', () => {
  assert.equal(pushRoomId({ redirect: '/chats/1119240219726532800' }), '1119240219726532800');
  for (const data of [
    { redirect: '/chats/' },
    { redirect: '/chats/1/members' },
    { redirect: '/chat/1' },
    { redirect: 'https://x/chats/1' },
    { redirect: 1 },
    {},
    null,
    undefined,
    'x',
  ]) {
    assert.equal(pushRoomId(data), null);
  }
});
