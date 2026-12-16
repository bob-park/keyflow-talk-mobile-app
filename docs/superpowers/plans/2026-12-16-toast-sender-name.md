# 새 메시지 토스트에 보낸 사람 이름 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 새 메시지 토스트의 내용 줄을 `보낸 사람 이름: 메시지` 로 띄운다.

**Architecture:** 내용 줄을 만드는 순수 함수 하나를 `src/utils/rooms.ts` 에 두고, `realtime.tsx` 의 메시지 핸들러가
`queryClient.ensureQueryData(userSummaryQuery(senderId))` 로 이름을 얻은 뒤 `showToast` 를 부른다. 토스트 컴포넌트와
`showToast` 는 바꾸지 않는다.

**Tech Stack:** TypeScript, TanStack Query, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-16-toast-sender-name-design.md`

## Global Constraints

- 형식: 제목은 방 이름 그대로, 내용 줄은 `이름: 메시지`. 구분자는 `': '` (ko·en 공통, 번역 키 없음).
- 1:1 방과 그룹 방 모두 똑같이 붙인다.
- 파일 메시지는 `이름: ` + 기존 `t('chat.attachment')`.
- 이름은 `userSummaryQuery(senderId)` 의 `username`.
- 토스트 모양(`selectedToast`), 띄우는 조건(`toastsMessage`), 푸시 알림, 의존성은 건드리지 않는다.
- 새 주석은 주변 코드처럼 짧게, 이유만 적는다.

## Review Focus

- 이름 요청이 실패한다(오프라인, 404) → 토스트는 이름 없이 메시지만 뜬다. 안 뜨면 안 된다. (Task 1 테스트: 이름 없음)
- `username` 이 빈 문자열이다 → `: 메시지` 가 아니라 메시지만 뜬다. (Task 1 테스트)
- 이름을 기다리는 사이 사용자가 그 방을 연다 → 토스트를 띄우지 않는다. (Task 2 시뮬레이터 확인이 어려우므로 코드 리뷰에서 본다)
- 캐시에 없는 사람이 연달아 두 번 보낸다 → 요청은 한 번, 토스트는 도착 순서대로 뜨고 마지막 메시지가 남는다.
  (`ensureQueryData` 가 진행 중인 요청에 합류한다; 리뷰에서 본다)
- 판정(`toastsMessage`)과 `applyServerMessage` 가 이름을 기다리지 않는다 → 방 목록·안 읽은 수는 지금처럼 곧바로 바뀐다.

---

### Task 1: 내용 줄을 만드는 함수

**Files:**
- Modify: `src/utils/rooms.ts` (`toastsMessage` 바로 아래)
- Test: `src/utils/rooms.test.ts` (`toastsMessage` 테스트 바로 아래)

**Interfaces:**
- Produces: `toastDescription(senderName: string | undefined, preview: string): string`

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`toastDescription` 을 import 목록에 알파벳 순으로 추가)

```ts
void test('toastDescription: the sender name before the preview, or the preview alone without a name', () => {
  assert.equal(toastDescription('박현우', '메세지'), '박현우: 메세지');
  assert.equal(toastDescription(undefined, '메세지'), '메세지'); // 이름을 못 받아옴
  assert.equal(toastDescription('', '메세지'), '메세지');
  assert.equal(toastDescription('박현우', ''), '박현우: ');
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `yarn test`
Expected: FAIL — `toastDescription` 을 export 하지 않는다.

- [ ] **Step 3: `toastDescription` 을 `src/utils/rooms.ts` 에 구현한다**

JSDoc 한 줄: 토스트의 내용 줄이고, 이름이 없으면 미리보기만이라는 것.

- [ ] **Step 4: 통과를 확인한다**

Run: `yarn test`
Expected: PASS, 실패 0.

- [ ] **Step 5: 커밋**

```bash
git add src/utils/rooms.ts src/utils/rooms.test.ts
git commit -m "feat: 토스트 내용 줄에 보낸 사람 이름을 붙이는 함수 추가"
```

### Task 2: 이름을 받아온 뒤 토스트 띄우기

**Files:**
- Modify: `src/domain/chat/queries/realtime.tsx` (`if (room && toasts) { … }` 블록, 현재 124~134행, 그리고 60행 위 JSDoc)

**Interfaces:**
- Consumes: `toastDescription(senderName: string | undefined, preview: string): string` (`@/utils/rooms`)

- [ ] **Step 1: 토스트 블록을 고친다**

핸들러는 동기 함수로 둔다(판정과 `applyServerMessage`, 그 뒤의 invalidate 는 지금 순서 그대로). 블록 안에서만:

1. 조건에 `message.senderId` 를 더해 타입을 좁힌다(`toastsMessage` 가 이미 null 을 거른다).
2. `queryClient.ensureQueryData(userSummaryQuery(message.senderId))` 를 부르고, 성공하면 `username`, 실패하면
   `undefined` 로 이어 간다(reject 가 밖으로 새지 않게).
3. 이어지는 콜백에서:
   - `useStore.getState().selectedRoomId === roomId` 면 그만둔다.
   - 제목은 지금과 같은 식으로 **여기서** 만든다(`directPartnerId` → 캐시의 partner → `roomDisplayTitle`).
     1:1 방은 보낸 사람이 곧 상대라, 방금 받아온 이름이 제목에도 쓰인다.
   - `showToast({ title, description: toastDescription(name, preview), onPress })`.
     `preview` 는 지금과 같다: `message.type === 'FILE' ? t('chat.attachment') : (message.contents ?? '')`.
     `showToast`, `t`, `router` 는 콜백 안에서 `toastRef.current` 로 읽는다.

- [ ] **Step 2: 훅의 JSDoc(56행)을 맞춘다**

"announced in a toast that opens the room" 문장에 보낸 사람 이름이 붙고, 그 이름을 받아온 뒤에 뜬다는 것을 한 구절로 더한다.

- [ ] **Step 3: Quality gates**

Run: `yarn test && yarn lint && yarn prettier && git status --short`
Expected: 테스트 실패 0, lint 오류 0, prettier 가 고친 파일은 이 작업이 건드린 파일뿐.

- [ ] **Step 4: 시뮬레이터 확인** (`docs/agents/workflows/dev-env.md` 의 방법대로)

다른 계정으로 메시지를 보내며 본다 — light/dark, ko/en:

- 그룹 방 텍스트: `방이름` / `이름: 메세지`
- 그룹 방 파일: `방이름` / `이름: (파일)` (en 은 en 문구)
- 1:1 방: `상대 이름` / `상대 이름: 메세지`
- 앱을 새로 켠 직후(이름이 캐시에 없음)의 첫 토스트에도 이름이 붙는다.
- 열어 둔 방·음소거한 방·내 메시지에는 토스트가 뜨지 않는다(회귀 없음).
- 토스트를 누르면 그 방으로 간다.

확인하지 못한 항목은 못 했다고 보고한다.

- [ ] **Step 5: 커밋**

```bash
git add src/domain/chat/queries/realtime.tsx
git commit -m "feat: 새 메시지 토스트에 보낸 사람 이름 표시"
```
