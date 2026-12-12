import type { ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextSocketAction, queueEvent, roomTopics, userQueue } from './events.ts';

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
