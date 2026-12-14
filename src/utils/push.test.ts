import assert from 'node:assert/strict';
import { test } from 'node:test';

import { iconBadgeCount, pushRoomId, tabBadgeCount } from './push.ts';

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

void test('tabBadgeCount: hidden at 0, 300+ above 300', () => {
  for (const n of [0, -1, undefined, Number.NaN]) assert.equal(tabBadgeCount(n), null);
  assert.equal(tabBadgeCount(12), '12');
  assert.equal(tabBadgeCount(300), '300');
  assert.equal(tabBadgeCount(301), '300+');
});
