import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StateCreator } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { createStore } from 'zustand/vanilla';

import type { ChatState } from './chat.state.ts';
import createChatSlice, { chatSessionDefaults, withDraft, withReply, withTyping } from './slice.ts';

// The devtools mutator only types the action name argument; it isn't needed to run the slice.
const newStore = () =>
  createStore<ChatState>()(immer(createChatSlice as unknown as StateCreator<ChatState, [['zustand/immer', never]]>));

void test('withDraft stores per-room text and forgets an empty one', () => {
  const a = withDraft({}, 'r1', 'hello');
  assert.deepEqual(a, { r1: 'hello' });
  const b = withDraft(a, 'r2', 'hi');
  assert.deepEqual(b, { r1: 'hello', r2: 'hi' });
  assert.deepEqual(withDraft(b, 'r1', ''), { r2: 'hi' });
  assert.deepEqual(a, { r1: 'hello' }, 'input not mutated');
});

void test('chatSessionDefaults resets per-account state', () => {
  const d = chatSessionDefaults();
  assert.deepEqual(d, {
    selectedRoomId: null,
    editingMessageId: null,
    roomSearch: '',
    connection: 'connecting',
    uploads: {},
    downloads: {},
    drafts: {},
    replies: {},
    typing: {},
    pinnedRoomIds: [],
  });
  assert.notEqual(chatSessionDefaults().pinnedRoomIds, d.pinnedRoomIds, 'fresh array each call');
  assert.notEqual(chatSessionDefaults().drafts, d.drafts, 'fresh objects each call');
});

void test('withReply stores the reply target per room and forgets it on null', () => {
  const reply = { id: '9', senderId: '7', type: 'TEXT' as const, text: 'hi' };
  const a = withReply({}, 'r1', reply);
  assert.deepEqual(a, { r1: reply });
  assert.deepEqual(withReply(a, 'r2', reply), { r1: reply, r2: reply });
  assert.deepEqual(withReply(a, 'r1', null), {});
  assert.deepEqual(a, { r1: reply }, 'input not mutated');
});

void test('withTyping records when a member last typed and forgets them on null', () => {
  const a = withTyping({}, 'r1', 'u1', 5);
  assert.deepEqual(a, { r1: { u1: 5 } });
  const b = withTyping(a, 'r1', 'u2', 7);
  assert.deepEqual(b, { r1: { u1: 5, u2: 7 } });
  assert.deepEqual(withTyping(b, 'r1', 'u1', null), { r1: { u2: 7 } });
  assert.deepEqual(withTyping(a, 'r1', 'u1', null), {}, 'an emptied room is dropped');
  assert.equal(withTyping(a, 'r2', 'u9', null), a, 'nothing to forget: same object');
  assert.deepEqual(a, { r1: { u1: 5 } }, 'input not mutated');
});

void test('sign-out clears the pins with the rest of the session state', () => {
  const store = newStore();
  const s = () => store.getState();
  s().setRoomPinned('a', true);
  s().setRoomPinned('b', true);
  s().prunePinned(['a']);
  assert.deepEqual(s().pinnedRoomIds, ['b']);
  s().selectRoom('b');
  s().setDraft('b', 'hi');
  s().resetChat();
  assert.deepEqual(s().pinnedRoomIds, []);
  assert.equal(s().selectedRoomId, null);
  assert.deepEqual(s().drafts, {});
  s().setRoomPinned('c', true);
  assert.deepEqual(s().pinnedRoomIds, ['c'], 'pinning works again after sign-out');
});

void test('setDownload keeps progress by attachment id and forgets it on null', () => {
  const store = newStore();
  const s = () => store.getState();
  s().setDownload('a1', { received: 5, total: 10 });
  s().setDownload('a2', { received: 0, total: null });
  s().setDownload('a1', null);
  assert.deepEqual(s().downloads, { a2: { received: 0, total: null } });
  s().resetChat();
  assert.deepEqual(s().downloads, {});
});

void test('the room search survives a layout switch (store, not screen state) and resets on sign-out', () => {
  const store = newStore();
  const s = () => store.getState();
  assert.equal(s().roomSearch, '');
  s().setRoomSearch('개발');
  assert.equal(s().roomSearch, '개발');
  s().resetChat();
  assert.equal(s().roomSearch, '');
});
