# 로그아웃 시 채팅방 고정 삭제 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그아웃하면 기기에 저장된 채팅방 고정(`pinnedRoomIds`)이 모두 지워진다.

**Architecture:** 로그아웃 때 이미 도는 `resetChat` 이 `chatSessionDefaults()` 로 계정 상태를 되돌린다. `pinnedRoomIds` 를 그 defaults 에 넣어 같이 비운다. 비운 값은 기존 zustand `persist` 가 AsyncStorage 에 그대로 쓴다.

**Tech Stack:** zustand (immer, persist), `node --test`

**Spec:** `docs/superpowers/specs/2026-12-15-clear-pins-on-logout-design.md`

## Global Constraints

- `resetChat` 호출 지점은 늘리지 않는다 (`src/domain/chat/queries/realtime.tsx:187` 한 곳).
- `src/shared/store/rootStore.ts` 의 `partialize` 는 건드리지 않는다.
- `queries/pins.tsx`, `queries/rooms.tsx` 의 "on this device" 주석은 그대로 둔다.
- UI, 문구, 토큰 변경 없음.
- 브랜치 `feature/clear-pins-on-logout`, 커밋 prefix 는 `fix:`.

## Review Focus

- 로그아웃 후 다시 고정: `resetChat` 뒤 `setRoomPinned` 가 정상 동작해야 한다 (defaults 가 매번 새 배열) → Task 1 Step 1 테스트.
- 로그아웃이 아닌 `resetChat`: 백그라운드 전환·소켓 재연결·토큰 갱신에 고정이 지워지면 안 된다 → 단위 테스트 불가, Task 1 Step 6 시뮬레이터 확인.
- 재시작 후 부활: 로그아웃 직후 앱을 죽였다 켜도 고정이 없어야 한다 (persist 반영) → Task 1 Step 6 시뮬레이터 확인.

---

### Task 1: `resetChat` 이 고정을 비운다

**Files:**
- Modify: `src/domain/chat/store/slice.ts` (`chatSessionDefaults`, 슬라이스 초기값)
- Modify: `src/domain/chat/store/chat.state.ts` (`ChatSession`, 주석 2곳)
- Test: `src/domain/chat/store/slice.test.ts`

- [ ] **Step 1: 테스트를 새 동작으로 바꾼다**

`chatSessionDefaults resets per-account state` 테스트: 기대 객체에 `pinnedRoomIds: []` 를 추가하고,
`assert.equal('pinnedRoomIds' in d, false);` 줄을 아래로 교체한다.

```ts
assert.notEqual(chatSessionDefaults().pinnedRoomIds, d.pinnedRoomIds, 'fresh array each call');
```

`pins survive sign-out while the session state resets` 테스트를 아래로 교체한다.

```ts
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
```

- [ ] **Step 2: 실패 확인**

Run: `node --test src/domain/chat/store/slice.test.ts`
Expected: 위 두 테스트 FAIL (`pinnedRoomIds` 가 defaults 에 없음 / `['b']` 가 남음)

- [ ] **Step 3: 구현**

- `chat.state.ts`: `ChatSession` 의 `Pick` 에 `'pinnedRoomIds'` 추가.
- `slice.ts`: `chatSessionDefaults()` 반환값에 `pinnedRoomIds: []` 추가, `createChatSlice` 의 별도 `pinnedRoomIds: [],` 줄 삭제.
- 주석 수정:
  - `slice.ts` `chatSessionDefaults`: `/** The account's chat state as before sign-in, pins included. */`
  - `chat.state.ts` `pinnedRoomIds`: `/** Rooms pinned on this device, newest pin first. Persisted while signed in; \`resetChat\` clears them. */`
  - `chat.state.ts` `resetChat`: `/** Back to \`chatSessionDefaults\` (sign-out). */`

- [ ] **Step 4: 통과 확인**

Run: `yarn test`
Expected: 전체 PASS

- [ ] **Step 5: Quality gates**

Run: `yarn lint && yarn prettier && npx tsc --noEmit`
Expected: 오류 없음, prettier 가 바꾼 파일 없음(있으면 포함해 커밋)

- [ ] **Step 6: 시뮬레이터 확인**

1. 방 2개 고정 → 앱 백그라운드/포그라운드 → 고정 유지.
2. 앱 종료 후 재실행 → 고정 유지.
3. 로그아웃 → 같은 계정 로그인 → "고정" 섹션 없음.
4. 다시 고정 → 로그아웃 → 앱 종료 후 재실행 → 다른 계정 로그인 → 이전 계정의 고정 방이 보이지 않음.

- [ ] **Step 7: Commit**

```bash
git add src/domain/chat/store/slice.ts src/domain/chat/store/chat.state.ts src/domain/chat/store/slice.test.ts
git commit -m "fix: 로그아웃하면 채팅방 고정도 지우도록 수정"
```
