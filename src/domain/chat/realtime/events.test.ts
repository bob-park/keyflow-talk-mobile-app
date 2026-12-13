import type { ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isChatMember,
  isChatMessage,
  isChatRoom,
  nextSocketAction,
  queueEvent,
  roomTopics,
  userQueue,
} from './events.ts';

const msg = { id: '7' } as ChatMessage;
const room = { id: '42', title: 't', lastMessage: null } as ChatRoom;

test('queueEvent: a room with a last message is that message', () => {
  assert.deepEqual(queueEvent({ ...room, lastMessage: msg }), { kind: 'message', message: msg });
});

test('queueEvent: a room without a last message is an invite', () => {
  assert.deepEqual(queueEvent(room), { kind: 'invite', room });
});

test('roomTopics and userQueue', () => {
  assert.deepEqual(roomTopics('7'), { messages: '/topic/rooms/7', members: '/topic/rooms/7/members' });
  assert.equal(userQueue('u1'), '/users/u1/queue');
});

test('nextSocketAction: start on entering active, stop on leaving it', () => {
  assert.equal(nextSocketAction('active', 'background'), 'stop');
  assert.equal(nextSocketAction('active', 'inactive'), 'stop');
  assert.equal(nextSocketAction('background', 'active'), 'start');
  assert.equal(nextSocketAction('inactive', 'active'), 'start');
  assert.equal(nextSocketAction('background', 'inactive'), null);
  assert.equal(nextSocketAction('active', 'active'), null);
});

test('isChatMessage: needs string id and roomId; attachments, when there, an array', () => {
  assert.equal(isChatMessage({ id: '1', roomId: '42', attachments: [] }), true);
  // The server leaves empty fields out.
  assert.equal(isChatMessage({ id: '1', roomId: '42' }), true);
  assert.equal(isChatMessage({ id: '1', roomId: '42', attachments: null }), true);
  for (const bad of [
    null,
    'x',
    {},
    { id: 1, roomId: '42', attachments: [] },
    { id: '1', attachments: [] },
    { id: '1', roomId: '42', attachments: 'x' },
    { id: '1', roomId: '42', attachments: {} },
  ]) {
    assert.equal(isChatMessage(bad), false, JSON.stringify(bad));
  }
});

test('isChatMember: needs string id, roomId and userId', () => {
  assert.equal(isChatMember({ id: '3', roomId: '42', userId: 'u1' }), true);
  for (const bad of [null, {}, { id: '3', roomId: '42' }, { id: '3', roomId: '42', userId: 5 }]) {
    assert.equal(isChatMember(bad), false, JSON.stringify(bad));
  }
});

test('isChatRoom: needs a string id and a valid or absent last message', () => {
  assert.equal(isChatRoom({ id: '42', lastMessage: null }), true);
  assert.equal(isChatRoom({ id: '42' }), true);
  assert.equal(isChatRoom({ id: '42', lastMessage: { id: '7', roomId: '42', attachments: [] } }), true);
  for (const bad of [null, 'not json', {}, { id: 42 }, { id: '42', lastMessage: { id: '7' } }]) {
    assert.equal(isChatRoom(bad), false, JSON.stringify(bad));
  }
});
