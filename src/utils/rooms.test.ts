import type { ChatMember, ChatMessage, ChatRoom } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  autoRoomTitle,
  buildRoomViews,
  bumpsTotalUnread,
  bumpsUnread,
  directPartnerId,
  filterRooms,
  hasRoom,
  mapRoomPages,
  missingPinnedIds,
  newRoomTitle,
  patchLastMessage,
  roomDisplayTitle,
  roomListRows,
  roomTitleError,
  roomsIn,
  toastDescription,
  toastsMessage,
  unreadBadge,
} from './rooms.ts';
import type { RoomPages, RoomView } from './rooms.ts';

const room = (id: string, createdDate: string, extra: Partial<ChatRoom> = {}) =>
  ({ id, title: id, createdDate, members: [], lastMessage: null, ...extra }) as ChatRoom;
const msg = (id: string, senderId: string, createdDate = '2026-11-08T10:00:00', roomId = 'a') =>
  ({ id, roomId, senderId, createdDate }) as ChatMessage;

void test('buildRoomViews keeps every room, reads me and last from the room, sorts by last activity', () => {
  const me = { id: 'm1', roomId: 'a', userId: 'me' } as ChatMember;
  const rooms = [
    room('a', '2026-11-01T09:00:00', { members: [me], lastMessage: msg('3', 'x', '2026-11-08T10:00:00') }),
    room('b', '2026-11-05T09:00:00'),
    // An older server: no members, no lastMessage.
    { id: 'c', title: 'c', createdDate: '2026-11-02T09:00:00' } as ChatRoom,
  ];
  const views = buildRoomViews(rooms, {}, { a: 4 });
  assert.deepEqual(
    views.map((v) => v.room.id),
    ['a', 'b', 'c'],
  );
  assert.equal(views[0]?.me, me);
  assert.equal(views[0]?.last?.id, '3');
  assert.equal(views[0]?.unread, 4);
  // Count not loaded, or its request failed.
  assert.equal(views[1]?.unread, 0);
  assert.equal(views[2]?.me, null);
  assert.equal(views[2]?.last, null);
  // The room on screen.
  assert.equal(buildRoomViews(rooms, {}, { a: 4 }, 'a')[0]?.unread, 0);
});

void test('buildRoomViews passes the loaded member list through', () => {
  const list = [{ id: 'm1', roomId: 'a', userId: 'me' } as ChatMember];
  assert.equal(buildRoomViews([room('a', '2026-11-01T09:00:00')], { a: list }, {})[0]?.members, list);
  assert.deepEqual(buildRoomViews([room('a', '2026-11-01T09:00:00')], {}, {})[0]?.members, []);
});

void test('unreadBadge', () => {
  assert.equal(unreadBadge(0), null);
  assert.equal(unreadBadge(7), '7');
  assert.equal(unreadBadge(99), '99');
  assert.equal(unreadBadge(100), '99+');
});

void test('patchLastMessage takes a newer message and an echo of the same one, ignores an older one', () => {
  const rooms = [room('a', '2026-11-01T09:00:00', { lastMessage: msg('5', 'x') }), room('b', '2026-11-01T09:00:00')];
  assert.equal(patchLastMessage(rooms, msg('6', 'x'))[0]?.lastMessage?.id, '6');
  const edited = { ...msg('5', 'x'), contents: 'edited' };
  assert.equal(patchLastMessage(rooms, edited)[0]?.lastMessage?.contents, 'edited');
  assert.equal(patchLastMessage(rooms, msg('4', 'x')), rooms);
  assert.equal(patchLastMessage(rooms, msg('1', 'x', undefined, 'b'))[1]?.lastMessage?.id, '1');
  assert.equal(patchLastMessage(rooms, msg('9', 'x', undefined, 'zzz')), rooms);
});

void test('bumpsUnread for a new message from someone else, even in the room on screen', () => {
  const a = room('a', '2026-11-01T09:00:00', { lastMessage: msg('5', 'x') });
  // Also the open room: it may be scrolled up, and mark-read zeroes the count once the message is seen.
  assert.equal(bumpsUnread(a, msg('6', 'x'), 'me'), true);
  // The room's first message.
  assert.equal(bumpsUnread(room('b', '2026-11-01T09:00:00'), msg('1', 'x'), 'me'), true);
  assert.equal(bumpsUnread(a, msg('6', 'me'), 'me'), false);
  // Edit and delete echoes.
  assert.equal(bumpsUnread(a, msg('5', 'x'), 'me'), false);
  assert.equal(bumpsUnread(a, msg('4', 'x'), 'me'), false);
  // A room the list doesn't have.
  assert.equal(bumpsUnread(undefined, msg('6', 'x'), 'me'), false);
});

void test("bumpsTotalUnread: someone else's new message, also in a room the list does not have yet", () => {
  const a = room('a', '2026-11-01T09:00:00', { lastMessage: msg('5', 'x') });
  assert.equal(bumpsTotalUnread(a, msg('6', 'x'), 'me'), true);
  assert.equal(bumpsTotalUnread(undefined, msg('6', 'x'), 'me'), true);
  assert.equal(bumpsTotalUnread(a, msg('6', 'me'), 'me'), false);
  assert.equal(bumpsTotalUnread(undefined, msg('6', 'me'), 'me'), false);
  // Edit and delete echoes.
  assert.equal(bumpsTotalUnread(a, msg('5', 'x'), 'me'), false);
});

void test('roomTitleError requires a trimmed title of at most 255 characters', () => {
  assert.equal(roomTitleError('   '), 'required');
  assert.equal(roomTitleError('x'.repeat(256)), 'tooLong');
  assert.equal(roomTitleError(` ${'x'.repeat(255)} `), null);
});

void test('filterRooms: case-insensitive substring of the title, Korean included', () => {
  const views = ['개발팀 회의', 'Design Review', '디자인'].map((title) => ({ title }));
  const titles = (q: string) => filterRooms(views, q).map((v) => v.title);
  assert.deepEqual(titles('  '), ['개발팀 회의', 'Design Review', '디자인']);
  assert.deepEqual(titles('design'), ['Design Review']);
  assert.deepEqual(titles('REV'), ['Design Review']);
  assert.deepEqual(titles('회의'), ['개발팀 회의']);
  assert.deepEqual(titles('디자'), ['디자인']);
  assert.deepEqual(titles('없음'), []);
});

void test('autoRoomTitle sorts names in Korean order and joins them with a comma', () => {
  assert.equal(autoRoomTitle(['이민호', '김지수', '박서연']), '김지수, 박서연, 이민호');
  assert.equal(autoRoomTitle(['김지수']), '김지수');
  assert.equal(autoRoomTitle([]), '');
});

void test('autoRoomTitle orders mixed Hangul and Latin names like Intl.Collator("ko")', () => {
  assert.equal(autoRoomTitle(['bob', '이민호', 'Alex', '김지수']), '김지수, 이민호, Alex, bob');
});

void test('autoRoomTitle leaves the input untouched', () => {
  const names = ['이민호', '김지수'];
  autoRoomTitle(names);
  assert.deepEqual(names, ['이민호', '김지수']);
});

const page = (rooms: ChatRoom[], number: number): RoomPages['pages'][number] => ({
  content: rooms,
  page: { number, size: 50, totalElements: 3, totalPages: 2 },
});

void test('roomsIn flattens every loaded page, and is empty before the first one', () => {
  const data = { pages: [page([room('a', 'x'), room('b', 'x')], 0), page([room('c', 'x')], 1)], pageParams: [0, 1] };
  assert.deepEqual(
    roomsIn(data).map((r) => r.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(roomsIn(undefined), []);
});

void test('mapRoomPages changes rooms page by page and keeps untouched data as it is', () => {
  const data = { pages: [page([room('a', 'x')], 0), page([room('c', 'x')], 1)], pageParams: [0, 1] };
  // Like `patchLastMessage`: the same array back when it has nothing to change.
  const renamed = mapRoomPages(data, (rooms) =>
    rooms.some((r) => r.id === 'c') ? rooms.map((r) => (r.id === 'c' ? { ...r, title: 'C' } : r)) : rooms,
  );
  assert.equal(renamed?.pages[1]?.content[0]?.title, 'C');
  assert.equal(renamed?.pages[0], data.pages[0]);
  assert.equal(renamed?.pageParams, data.pageParams);
  // Nothing changed: the same object, so no observer re-renders.
  assert.equal(
    mapRoomPages(data, (rooms) => rooms),
    data,
  );
  assert.equal(
    mapRoomPages(undefined, (rooms) => rooms),
    undefined,
  );
});

void test('hasRoom finds a room in any cached rooms list', () => {
  const data = { pages: [page([room('1', 'x')], 0)], pageParams: [0] };

  assert.equal(hasRoom([undefined, data], '1'), true);
  assert.equal(hasRoom([undefined, data], '2'), false);
  assert.equal(hasRoom([], '1'), false);
});

void test('a message heard twice (topic, then queue) bumps unread once', () => {
  const r = room('1', 'x');
  const m = msg('7', 'other', '2026-11-08T10:00:00', '1');

  assert.equal(bumpsUnread(r, m, 'me'), true);
  const [patched] = patchLastMessage([r], m);
  assert.equal(bumpsUnread(patched, m, 'me'), false);
});

const member = (userId: string, leftAt: string | null = null) => ({ id: `m-${userId}`, userId, leftAt }) as ChatMember;

void test('directPartnerId is the other active member of a two-person room', () => {
  assert.equal(directPartnerId([member('me'), member('b')], 'me'), 'b');
  assert.equal(directPartnerId([member('me'), member('b'), member('c', '2026-11-01T00:00:00')], 'me'), 'b');
  assert.equal(directPartnerId([member('me'), member('b'), member('c')], 'me'), null);
  assert.equal(directPartnerId([member('me')], 'me'), null);
  assert.equal(directPartnerId([member('a'), member('b')], 'me'), null);
  assert.equal(directPartnerId([], undefined), null);
});

void test('roomDisplayTitle shows the partner for an auto title and keeps a custom one', () => {
  assert.equal(roomDisplayTitle('가영, 나래', '나래', '가영'), '가영');
  assert.equal(roomDisplayTitle('가영', '나래', '가영'), '가영');
  // Whatever order the creator's machine sorted the two names in.
  assert.equal(roomDisplayTitle('나래, 가영', '나래', '가영'), '가영');
  assert.equal(roomDisplayTitle('나래', '나래', '가영'), '가영');
  assert.equal(roomDisplayTitle('프로젝트 논의', '나래', '가영'), '프로젝트 논의');
  assert.equal(roomDisplayTitle('가영, 나래', '나래', undefined), '가영, 나래');
  assert.equal(roomDisplayTitle('가영', null, '가영'), '가영');
  assert.equal(roomDisplayTitle('가영, 나래', null, '가영'), '가영, 나래');
});

void test('buildRoomViews titles a direct room by the partner and leaves the rest', () => {
  const rooms = ['d', 'g', 'n'].map((id) => room(id, 'x', { title: '가영, 나래', members: [member('me')] }));
  const members = { d: [member('me'), member('b')], g: [member('me'), member('b'), member('c')] };
  const names = { myName: '나래', nameOf: { b: '가영' } };
  const titles = Object.fromEntries(buildRoomViews(rooms, members, {}, null, names).map((v) => [v.room.id, v.title]));

  assert.deepEqual(titles, { d: '가영', g: '가영, 나래', n: '가영, 나래' });
  assert.equal(buildRoomViews(rooms, members, {})[0]?.title, '가영, 나래');
});

void test('newRoomTitle: typed wins, one pick gets both names, otherwise blank', () => {
  assert.equal(newRoomTitle('  회의  ', '나래', ['가영']), '회의');
  assert.equal(newRoomTitle('', '나래', ['가영']), '가영, 나래');
  assert.equal(newRoomTitle('   ', null, ['가영']), '가영');
  assert.equal(newRoomTitle('', '나래', ['가영', '다솜']), '');
  assert.equal(newRoomTitle('', '나래', []), '');
});

// Last activity: b 12:00, c 11:00, a 10:00, d 09:00.
const pinRooms = [
  room('a', '2026-11-08T10:00:00'),
  room('b', '2026-11-08T12:00:00'),
  room('c', '2026-11-08T11:00:00'),
  room('d', '2026-11-08T09:00:00'),
];
const ids = (views: RoomView[]) => views.map((v) => v.room.id);

void test('buildRoomViews marks pinned rooms and keeps the activity order', () => {
  const views = buildRoomViews(pinRooms, {}, {}, null, undefined, new Set(['a', 'd']));
  // The order is every list's (the command palette too); only the sidebar groups pinned rooms.
  assert.deepEqual(ids(views), ['b', 'c', 'a', 'd']);
  assert.deepEqual(
    views.map((v) => v.pinned),
    [false, false, true, true],
  );
  assert.ok(buildRoomViews(pinRooms, {}, {}).every((v) => !v.pinned));
});

void test('buildRoomViews finds my member in the member list when the room carries none', () => {
  // A pinned room loaded by itself: `get_room` sends no members.
  const mine = { id: 'm9', roomId: 'a', userId: 'me', leftAt: null } as ChatMember;
  const other = { id: 'm8', roomId: 'a', userId: 'x', leftAt: null } as ChatMember;
  const names = { myName: null, nameOf: {}, myId: 'me' };
  const [view] = buildRoomViews([room('a', '2026-11-01T09:00:00')], { a: [other, mine] }, {}, null, names);
  assert.equal(view?.me, mine);
  // Not before the members load, and not a member that isn't me.
  assert.equal(buildRoomViews([room('a', '2026-11-01T09:00:00')], {}, {}, null, names)[0]?.me, null);
  assert.equal(buildRoomViews([room('a', '2026-11-01T09:00:00')], { a: [other] }, {}, null, names)[0]?.me, null);
});

void test('missingPinnedIds lists pinned rooms that are not loaded', () => {
  assert.deepEqual(missingPinnedIds(['a', 'x'], pinRooms), ['x']);
  assert.deepEqual(missingPinnedIds([], pinRooms), []);
});

void test('roomListRows groups pinned rooms first under headers, each group by last activity', () => {
  const kinds = (pinned: string[], sectioned = true) =>
    roomListRows(buildRoomViews(pinRooms, {}, {}, null, undefined, new Set(pinned)), sectioned).map((r) =>
      r.kind === 'section' ? `#${r.id}` : r.view.room.id,
    );
  assert.deepEqual(kinds(['a', 'd']), ['#pinned', 'a', 'd', '#chats', 'b', 'c']);
  assert.deepEqual(kinds([]), ['b', 'c', 'a', 'd']);
  // No empty "chats" section.
  assert.deepEqual(kinds(['a', 'b', 'c', 'd']), ['#pinned', 'b', 'c', 'a', 'd']);
  // A search result: no headers, no pinned-first order.
  assert.deepEqual(kinds(['a', 'd'], false), ['b', 'c', 'a', 'd']);
});

void test('toastsMessage: a new message from someone else in a room that is neither open nor muted', () => {
  const r = room('a', '2026-11-08T09:00:00', { lastMessage: msg('5', 'u2') });
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', null, false), true);
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', 'b', false), true); // 다른 방이 열려 있음
  assert.equal(toastsMessage(r, msg('6', 'me'), 'me', null, false), false); // 내 메시지
  assert.equal(toastsMessage(r, msg('5', 'u2'), 'me', null, false), false); // 수정·삭제 되울림, 두 번째 도착
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', 'a', false), false); // 열어 둔 방
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', null, true), false); // 음소거
  assert.equal(toastsMessage(undefined, msg('6', 'u2'), 'me', null, false), false); // 목록에 없는 방
  assert.equal(toastsMessage(r, { ...msg('6', 'u2'), senderId: null }, 'me', null, false), false); // 시스템 메시지
});

void test('toastDescription: the sender name before the preview, or the preview alone without a name', () => {
  assert.equal(toastDescription('박현우', '메세지'), '박현우: 메세지');
  assert.equal(toastDescription(undefined, '메세지'), '메세지'); // 이름을 못 받아옴
  assert.equal(toastDescription('', '메세지'), '메세지');
  assert.equal(toastDescription('박현우', ''), '박현우'); // 내용이 비면 콜론도 없다
});
