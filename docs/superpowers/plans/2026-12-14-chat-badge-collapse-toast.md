# 채팅 배지·긴 메시지 접기·새 메시지 토스트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 4글자 확장자 배지를 한 줄로 맞추고, 4줄 넘는 메시지를 접고, 다른 방의 새 메시지를 토스트로 알린다.

**Architecture:** 서로 독립인 세 변경. 배지와 접기는 각 컴포넌트 안에서 끝난다. 토스트는 판정을 `src/utils/rooms.ts` 의 순수 함수로 두고, `useChatEvents` 의 메시지 핸들러가 `NotificationContext.showToast` 를 부른다.

**Tech Stack:** Expo / React Native, NativeWind, react-i18next, TanStack Query, zustand, `react-native-toast-message`(설치됨), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-chat-badge-collapse-toast-design.md`

## Global Constraints

- 브랜치 `feature/chat-badge-collapse-toast`. 새 의존성 없음.
- 토스트 모양(`selectedToast`)과 푸시 수신 리스너는 바꾸지 않는다.
- 배지 라벨 규칙(`fileBadge`, 4글자 자르기)은 바꾸지 않는다.
- 문구: ko "펼쳐보기" / "접기", en "Show more" / "Show less". 키는 `chat.showMore` / `chat.showLess`.
- 컴포넌트 섹션 주석(`// hooks`, `// state`, `// handle` …)과 import 순서는 `docs/agents/conventions/` 를 따른다.
- 커밋은 `feat:` / `fix:` / `test:` prefix + 한국어 한 줄 (이 저장소의 기존 커밋처럼).
- 각 task 끝: `yarn lint`, `yarn prettier`, `yarn test` 통과.

## Review Focus

1. 접기/펼치기로 높이가 바뀔 때 목록이 맨 아래로 튀지 않는다 (`maintainVisibleContentPosition.autoscrollToBottomThreshold: 0.2` 가 맨 아래 근처에서 끌어당길 수 있다) — Task 2 시뮬레이터 확인.
2. 앱 글자 크기를 키운 상태에서도 4줄 초과만 접히고, 펼친 뒤 "접기"가 동작한다 — Task 2 시뮬레이터 확인.
3. 링크가 든 긴 메시지: 접힌 상태에서도 보이는 링크는 눌리고, 버튼을 눌러도 길게 누르기 메뉴가 뜨지 않는다 — Task 2 시뮬레이터 확인.
4. 방 목록의 방에 내 멤버가 실려 오지 않은 경우(`room.members` 없음)에도 음소거가 지켜진다 — Task 3 테스트(`myMember` 로 멤버 캐시까지 본다).
5. 같은 메시지가 방 토픽과 내 큐로 두 번 와도, 그리고 수정·삭제 되울림에도 토스트는 0~1번 — Task 3 테스트.

---

### Task 1: 4글자 배지 글자 크기

**Files:**
- Modify: `src/domain/chat/components/FileRow.tsx` (배지 `Text`, 현재 `style={{ fontSize: 10.5 }}`)

- [ ] **Step 1: 배지 `Text` 수정**

`fontSize` 를 `badge.label.length >= 4 ? 8.5 : 10.5` 로, `numberOfLines={1}` 추가. `allowFontScaling={false}` 와 위 주석은 유지하고, 주석에 "4글자는 8.5: 32pt 칸에 한 줄로" 한 마디를 덧붙인다.

- [ ] **Step 2: 시뮬레이터 확인**

`a.docx`, `a.json`, `a.webm`(video 색), `a.pdf`(3글자, 변화 없어야 함) 를 보낸 방에서 배지가 한 줄로 칸 안에 들어가는지 light/dark 로 본다. 넘치거나 너무 작으면 8.5 를 ±0.5 조정한다.

- [ ] **Step 3: `yarn lint && yarn prettier && yarn test`, 커밋**

`fix: 파일 배지의 4글자 확장자가 칸을 넘치지 않게 글자를 줄임`

---

### Task 2: 긴 메시지 접기

**Files:**
- Modify: `src/domain/chat/components/MessageBubble.tsx`
- Modify: `src/shared/i18n/locales/ko.json`, `src/shared/i18n/locales/en.json` (`chat.showMore`, `chat.showLess`)

**Interfaces:**
- Produces: 없음 (말풍선 안에서 끝난다). 상수 `MAX_LINES = 4` 를 `MessageBubble.tsx` 맨 위에 둔다.

- [ ] **Step 1: i18n 키 추가**

`chat.showMore`: "펼쳐보기" / "Show more", `chat.showLess`: "접기" / "Show less".

- [ ] **Step 2: 줄 수 판정과 자르기**

`MessageBubble` 에 state 두 개: `overflows`(기본 `false`), `expanded`(기본 `false`).
메시지 `Text`(삭제·파일이 아닌 것)에:

- `onTextLayout={(e) => !overflows && setOverflows(e.nativeEvent.lines.length > MAX_LINES)}` — `numberOfLines` 가 걸린 뒤에는 줄 수가 4로 보고되므로 `true` 가 된 값은 되돌리지 않는다.
- `numberOfLines={overflows && !expanded ? MAX_LINES : undefined}`.
- 글이 수정되면 다시 재야 한다: `message.lastModifiedDate` 가 바뀌면 두 state 를 초기화한다(`Text` 는 이미 `key={message.lastModifiedDate}` 로 새로 그려진다).

FlashList 가 줄을 재활용하므로, 다른 메시지로 바뀔 때도 초기화돼야 한다: 초기화 기준을 `message.id` + `message.lastModifiedDate` 로 둔다.

- [ ] **Step 3: 버튼**

`overflows && !message.deleted` 일 때 `Text` 바로 아래(말풍선 `Pressable` 안)에:

- `Pressable`, `accessibilityRole="button"`, `accessibilityState={{ expanded }}`, `hitSlop` 으로 높이 44pt 이상, `className="mt-1 self-center active:opacity-60"`.
- 안의 `Text`: `text-[11px] font-semibold` + 말풍선 글자색(`textClass`), 문구는 `expanded ? t('chat.showLess') : t('chat.showMore')`.
- `onPress={() => setExpanded((v) => !v)}`.

- [ ] **Step 4: VoiceOver 동작**

말풍선이 하나의 요소라 안쪽 버튼은 닿지 않는다. `a11yActions` 에 `overflows` 일 때 `{ name: 'toggle', label: 위와 같은 문구 }` 를 추가하고 `handleAccessibilityAction` 에서 `'toggle'` 을 처리한다.

- [ ] **Step 5: 시뮬레이터 확인 (Review Focus 1~3)**

- 딱 4줄 메시지: 버튼 없음. 5줄 이상: "…" + "펼쳐보기", 누르면 전체 + "접기".
- 내 말풍선 / 상대 말풍선, light/dark, ko/en.
- 맨 아래 근처의 긴 메시지를 펼치고 접을 때 목록이 튀는지. 튀면 `MessageList` 에서 가장 작은 방법으로 막는다(예: 토글 직후 한 번의 높이 변화 동안 자동 따라가기를 건너뛰기) — 방법은 목록 구현을 보고 정하고, 막은 이유를 주석 한 줄로 남긴다.
- 설정에서 앱 글자 크기를 키운 상태, 링크가 든 긴 메시지.

- [ ] **Step 6: `yarn lint && yarn prettier && yarn test`, 커밋**

`feat: 4줄 넘는 메시지를 접고 '펼쳐보기'/'접기'로 여닫게 함`

---

### Task 3: 새 메시지 토스트

**Files:**
- Modify: `src/utils/rooms.ts`, `src/utils/rooms.test.ts`
- Modify: `src/shared/providers/notification/NotificationProvider.tsx`
- Modify: `src/domain/chat/queries/realtime.tsx`

**Interfaces:**
- Produces (`src/utils/rooms.ts`):
  `export function toastsMessage(room: ChatRoom | undefined, message: ChatMessage, myId: string, openRoomId: string | null, muted: boolean): boolean`
- Produces (`NotificationContextType.showToast`):
  `(message: { title: string; description?: string; onPress?: () => void }) => void`

- [ ] **Step 1: 실패하는 테스트** (`src/utils/rooms.test.ts`, 파일의 기존 `room` / `msg` 헬퍼 사용)

```ts
void test('toastsMessage: a new message from someone else in a room that is neither open nor muted', () => {
  const r = room('a', '2026-11-08T09:00:00', { lastMessage: msg('5', 'u2') });
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', null, false), true);
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', 'b', false), true); // 다른 방이 열려 있음
  assert.equal(toastsMessage(r, msg('6', 'me'), 'me', null, false), false); // 내 메시지
  assert.equal(toastsMessage(r, msg('5', 'u2'), 'me', null, false), false); // 수정·삭제 되울림, 두 번째 도착
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', 'a', false), false); // 열어 둔 방
  assert.equal(toastsMessage(r, msg('6', 'u2'), 'me', null, true), false); // 음소거
  assert.equal(toastsMessage(undefined, msg('6', 'u2'), 'me', null, false), false); // 목록에 없는 방
});
```

- [ ] **Step 2: `yarn test` — `toastsMessage` 가 없어 실패하는지 확인**

- [ ] **Step 3: `toastsMessage` 구현**

`bumpsUnread(room, message, myId)` 이고 `room.id !== openRoomId` 이고 `!muted`. `bumpsUnread` 옆에 두고, "`patchLastMessage` 전에 물어야 한다"는 같은 주의를 주석에 적는다.

- [ ] **Step 4: `yarn test` 통과 확인**

- [ ] **Step 5: `showToast` 에 `onPress`**

`NotificationProvider.tsx`: `showToast` 인자와 `NotificationContextType` 에 `onPress?: () => void` 추가, `Toast.show({ …, onPress: () => { Toast.hide(); onPress?.(); } })`. `toastConfig.selectedToast` 는 받은 `onPress` 를 바깥 `View` 대신 `Pressable` 로 연결한다(모양·클래스는 그대로, `accessibilityRole="button"`). 푸시 리스너의 호출은 그대로 둔다.

- [ ] **Step 6: 핸들러에서 토스트**

`realtime.tsx` 의 `handlersRef.current.message` 안, `applyServerMessage` **전에**:

- 방: 이미 구한 `lists` 에서 `roomsIn` 으로 `roomId` 의 방을 찾는다.
- 음소거: `myMember(room, queryClient.getQueryData(membersQueryKey(roomId)), myId)?.muted ?? false`.
- 열린 방: `useStore.getState().selectedRoomId`.
- `toastsMessage(...)` 가 참이면 `applyServerMessage` 뒤가 아니라 그 자리에서 값을 잡아 두고 토스트를 띄운다:
  - 제목: 방 목록 화면이 `buildRoomViews` 에 넘기는 `RoomNames` 와 같은 재료(내 이름, 멤버 캐시, 사용자 요약 캐시)로 `roomDisplayTitle` 을 부른다. 캐시에 없으면 `room.title`.
  - 내용: `message.type === 'FILE' ? t('chat.attachment') : (message.contents ?? '')`.
  - `onPress`: `router.push({ pathname: '/chats/[roomId]', params: { roomId } }, { dangerouslySingular: true })` (방 목록의 이동과 같은 호출).

핸들러는 한 번만 만들어지므로 `showToast`, `t`, `router` 는 `myIdRef` 처럼 ref 로 읽는다.

- [ ] **Step 7: 시뮬레이터 확인**

다른 계정(또는 데스크탑 앱)에서 보내며 확인한다:

- 방 목록 화면·설정 탭·다른 방에 있을 때: 토스트 1번, 누르면 그 방으로 이동.
- 그 방을 열어 둔 때, 음소거한 방, 내가 보낸 메시지, 상대가 메시지를 수정·삭제한 때: 토스트 없음.
- 실제 기기에서 푸시와 겹쳐 두 번 뜨는지 본다. 뜨면 고치지 말고 보고한다(spec: 다음 작업).
- light/dark, ko/en.

- [ ] **Step 8: `yarn lint && yarn prettier && yarn test`, 커밋**

`feat: 다른 방에 새 메시지가 오면 토스트로 알리고, 누르면 그 방으로 감`

---

## 끝난 뒤

`AGENTS.md` "Before finishing a branch": 변경된 UI 파일에 `better-interface` 스킬을 돌리고 `HIGH` 만 고친 뒤 `finishing-a-development-branch` 로 간다.
