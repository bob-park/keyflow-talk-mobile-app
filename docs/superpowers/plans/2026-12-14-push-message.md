# Push Message Handling & App Icon Badge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App icon badge tracks my total unread count (capped at 300), foreground pushes are silent (the websocket toast covers them), tapping a push opens its room, and opening a room clears that room's pushes.

**Architecture:** Pure helpers in `src/utils/push.ts` (tested with `node --test`). A React Query query on `['chat', 'unread', 'me']` feeds `setBadgeCountAsync`; existing invalidations of the `['chat', 'unread']` prefix plus two new ones keep it fresh. Push-tap routing lives in a hook mounted in the signed-in `(tabs)` layout, so it never runs before login.

**Tech Stack:** Expo SDK 58, expo-notifications ~58.1.11, expo-router ~58, @tanstack/react-query v5, ky.

**Spec:** `docs/superpowers/specs/2026-12-14-push-message-design.md`

## Global Constraints

- Branch `feature/push-message`; commit prefixes per `docs/agents/workflows/git.md`.
- Total unread endpoint: `GET api/v1/chat/rooms/me/unread` → `{ count: number }`.
- Icon badge = `min(count, 300)`; never a string.
- Push data key is `redirect`; the server sends `/chats/{roomId}`. Only that shape navigates.
- On iOS, a remote push's `content.data` is the payload's top-level `body` dict (`NotificationRecords.swift:331`).
- Quality gates after each task: `yarn test`, `yarn lint`, `yarn prettier`.

## Review Focus

- Sign-out: the badge must drop to 0 (badge hook unmount sets 0) — Task 2.
- Cold start from a push tap: the room opens once, and a later remount of `(tabs)` (sign-out/in) does not reopen it (`clearLastNotificationResponse`) — Task 3.
- Push tap while another room is open: the new room replaces it, back goes to the list (same as the toast) — Task 3.
- Malformed `redirect` (`/chats/`, `/chats/1/members`, `https://…`, number, missing): ignored, no navigation — Task 1 tests.
- Negative/undefined count from the server: badge 0 — Task 1 tests.

---

### Task 1: Push helpers

**Files:**
- Create: `src/utils/push.ts`
- Test: `src/utils/push.test.ts`

**Interfaces:**
- Produces:
  - `export const BADGE_MAX = 300`
  - `iconBadgeCount(count: number | undefined): number` — clamps to `[0, 300]`, non-finite → 0.
  - `pushRoomId(data: unknown): string | null` — returns `roomId` when `data` is an object whose `redirect` is a string matching `/^\/chats\/([^/?#]+)$/`, else `null`.

- [ ] **Step 1: Write the failing tests** (style of `src/utils/rooms.test.ts`: `void test(...)`, `assert` from `node:assert/strict`)

```ts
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
    { redirect: '/chats/' }, { redirect: '/chats/1/members' }, { redirect: '/chat/1' },
    { redirect: 'https://x/chats/1' }, { redirect: 1 }, {}, null, undefined, 'x',
  ]) assert.equal(pushRoomId(data), null);
});
```

- [ ] **Step 2: Run** `yarn test` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** both functions in `src/utils/push.ts`.
- [ ] **Step 4: Run** `yarn test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: 푸시 redirect 와 배지 숫자 helper 추가`

### Task 2: Total unread → app icon badge

**Files:**
- Modify: `src/domain/chat/apis/chat.ts` (Rooms section)
- Modify: `src/domain/chat/queries/members.tsx` (key + query + hook, next to `unreadQueryKey`; `useMarkRead` `onSettled`)
- Modify: `src/domain/chat/queries/realtime.tsx` (`handlersRef.current.message`)
- Modify: `src/app/(tabs)/_layout.tsx`
- Modify: `src/shared/providers/notification/NotificationProvider.tsx` (`shouldSetBadge: false`)

**Interfaces:**
- Consumes: `iconBadgeCount` (Task 1).
- Produces:
  - `getMyUnread(): Promise<number>` — `api.get('api/v1/chat/rooms/me/unread').json<{ count: number }>()` → `count`.
  - `export const myUnreadQueryKey = ['chat', 'unread', 'me']` — under the `['chat', 'unread']` prefix so socket catch-up (`CATCH_UP_KEYS`) and `rooms.tsx:156` already reload it.
  - `useIconBadge(): void` — `useQuery({ queryKey: myUnreadQueryKey, queryFn: getMyUnread, refetchOnWindowFocus: true })`; effect on `data` calls `Notifications.setBadgeCountAsync(iconBadgeCount(data))` (skip while `data === undefined`); unmount (= sign-out) calls `setBadgeCountAsync(0)`.

- [ ] **Step 1:** Add `getMyUnread` to `chat.ts`.
- [ ] **Step 2:** Add `myUnreadQueryKey` and `useIconBadge` to `members.tsx`.
- [ ] **Step 3:** In `useMarkRead` `onSettled`, also `invalidateQueries({ queryKey: myUnreadQueryKey })`.
- [ ] **Step 4:** In the realtime `message` handler, after `applyServerMessage`, `invalidateQueries({ queryKey: myUnreadQueryKey })`.
- [ ] **Step 5:** Call `useIconBadge()` in `TabLayout` next to `useChatEvents()`.
- [ ] **Step 6:** In `setNotificationHandler`, `shouldSetBadge: false` (the query owns the badge; done fully in Task 3).
- [ ] **Step 7: Verify** `yarn test && yarn lint` pass; iOS simulator: icon badge shows the server count after backgrounding; reading a room lowers it.
- [ ] **Step 8: Commit** `feat: 전체 안 읽은 수를 앱 아이콘 배지에 표시`

### Task 3: Foreground silence, push tap → room, clear room pushes

**Files:**
- Modify: `src/shared/providers/notification/NotificationProvider.tsx:46-55, 95-107`
- Create: `src/domain/notifications/hooks/usePushRedirect.ts`
- Create: `src/domain/notifications/hooks/useDismissRoomPushes.ts`
- Modify: `src/app/(tabs)/_layout.tsx`
- Modify: `src/app/(tabs)/chats/[roomId]/index.tsx`
- Modify: `src/domain/chat/queries/realtime.tsx` (toast `onPress` uses the shared opener)
- Create: `src/domain/chat/navigation.ts`

**Interfaces:**
- Consumes: `pushRoomId` (Task 1).
- Produces:
  - `openRoom(router: Router, roomId: string): void` in `src/domain/chat/navigation.ts` — moved verbatim from the toast `onPress` in `realtime.tsx` (`dismissTo('/chats')` when `useStore.getState().selectedRoomId` is set, then `router.push({ pathname: '/chats/[roomId]', params: { roomId } }, { dangerouslySingular: true })`). The `segments.includes('chats')` check is dropped: a set `selectedRoomId` already means a room is in the chats stack. Toast keeps calling it.
  - `usePushRedirect(): void` — Expo's documented pattern: on mount, `Notifications.getLastNotificationResponse()`; if `pushRoomId(response.notification.request.content.data)` is non-null, `openRoom` then `Notifications.clearLastNotificationResponse()`; plus `addNotificationResponseReceivedListener` doing the same. Only `actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER`.
  - `useDismissRoomPushes(roomId: string): void` — when the screen mounts and whenever `useAppActive()` turns true: `getPresentedNotificationsAsync()`, `dismissNotificationAsync(n.request.identifier)` for each where `pushRoomId(n.request.content.data) === roomId`. Errors are ignored (`.catch(() => {})`): a leftover notification is harmless.

- [ ] **Step 1:** `setNotificationHandler.handleNotification` returns all four flags `false` (`shouldPlaySound`, `shouldSetBadge`, `shouldShowBanner`, `shouldShowList`). Remove the `addNotificationReceivedListener` toast and the empty response listener from `NotificationProvider`.
- [ ] **Step 2:** Create `navigation.ts` with `openRoom`; switch the realtime toast `onPress` to it.
- [ ] **Step 3:** Create `usePushRedirect`; call it in `TabLayout`.
- [ ] **Step 4:** Create `useDismissRoomPushes`; call it in the room screen with its `roomId`.
- [ ] **Step 5: Verify** `yarn test && yarn lint && yarn prettier`; simulator checks in Task 4.
- [ ] **Step 6: Commit** `feat: 푸시를 누르면 채팅방으로 이동하고 열린 방의 푸시를 지움`

### Task 4: Simulator push testing

**Files:**
- Create: `scripts/push/room.apns`
- Modify: `docs/agents/workflows/dev-env.md` (short "Push on the iOS simulator" section)

**Interfaces:** none.

- [ ] **Step 1:** `scripts/push/room.apns`:

```json
{
  "Simulator Target Bundle": "com.malgn.keyflow-talk",
  "aps": { "alert": { "title": "홍길동", "body": "안녕하세요" }, "sound": "default" },
  "body": { "redirect": "/chats/<roomId>" }
}
```

- [ ] **Step 2:** Document: replace `<roomId>` with a real room id, then `xcrun simctl push booted com.malgn.keyflow-talk scripts/push/room.apns` (or drag the file onto the simulator). Requires a dev build (`expo run:ios`), not Expo Go.
- [ ] **Step 3: Verify on the iOS simulator** (record results):
  - App foreground → push sends nothing visible; websocket toast still appears for real messages.
  - App background → banner shows; tap → room opens.
  - App killed → tap → app launches into the room; sign out and back in → it does not reopen.
  - Another room open, push for room B tapped → B replaces it, back goes to the list.
  - Two pushes for room A in Notification Center, open A → both gone; push for B remains.
  - Light/dark, ko/en unaffected (no UI change).
- [ ] **Step 4: Commit** `docs: 시뮬레이터 푸시 테스트 방법 추가`
