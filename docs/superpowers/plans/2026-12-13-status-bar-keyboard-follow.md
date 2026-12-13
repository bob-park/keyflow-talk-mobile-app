# 상단 바 테마 · 키보드 시 최신 메시지 보이기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 테마 설정에 맞춰 상단 바 색이 바뀌고, 맨 아래를 보던 중 키보드가 올라오면 최신 메시지가 보이게 한다.

**Architecture:** 상단 바는 react-native-screens 가 쥐고 있다는 가설을 시뮬레이터에서 확인한 뒤, 각 native Stack 의 `screenOptions.statusBarStyle` 을 해석된 테마로 지정한다. 키보드는 `MessageList` 의 `FlashList` `onLayout` 에서 높이가 줄면, 직전에 맨 아래였을 때만 `scrollToEnd`.

**Tech Stack:** Expo Router (native Stack / react-native-screens), NativeWind 5 `useColorScheme`, FlashList v2.

**Spec:** `docs/superpowers/specs/2026-12-13-status-bar-keyboard-follow-design.md`

## Global Constraints

- 사진 뷰어(`src/app/(tabs)/chats/viewer.tsx`)의 상단 바는 `light` 유지.
- 이전 메시지를 읽는 중(맨 아래 아님)이면 키보드가 올라와도 스크롤하지 않는다.
- reduce motion 이면 `animated: false` (`handleTypingShown` 과 동일하게 `!reduceMotion`).
- `Info.plist` 의 `UIViewControllerBasedStatusBarAppearance` 는 바꾸지 않는다.
- Quality gates: `yarn lint`, `yarn prettier`, iOS 시뮬레이터 light/dark 확인.
- 컴포넌트 테스트 러너가 없다(`yarn test` 는 `src/**/*.test.ts` 유틸만). 두 작업 모두 시뮬레이터 확인이 검증이다.

## Review Focus

- 기기 다크 + 앱 라이트(그리고 반대): 상단 바가 배경과 대비돼야 한다 — Task 1 Step 4.
- 테마를 "시스템" 으로 두고 기기 테마를 바꿈: 상단 바가 따라 바뀌어야 한다 — Task 1 Step 4.
- 뷰어를 열었다 닫음: 닫은 뒤 상단 바가 테마 색으로 돌아와야 한다 — Task 1 Step 4.
- 이전 메시지를 읽던 중 입력창 탭: 위치가 그대로여야 한다 — Task 2 Step 3.
- 키보드가 내려가며 목록이 커질 때: 스크롤이 튀지 않아야 한다(높이 증가엔 아무것도 안 함) — Task 2 Step 3.

---

### Task 1: 상단 바를 테마에 맞추기

**Files:**
- Modify: `src/app/_layout.tsx` (루트 `Stack` `screenOptions`)
- Modify: `src/app/(tabs)/chats/_layout.tsx` (`Stack` `screenOptions`, `viewer` 화면 옵션)
- Modify: `src/app/(tabs)/settings/_layout.tsx` (`Stack` `screenOptions`)

**Interfaces:**
- Consumes: `useColorScheme` from `nativewind` (루트 레이아웃이 이미 쓰는 것과 같은 소스).
- Produces: 없음.

- [ ] **Step 1: 가설 확인.** iOS 시뮬레이터를 다크로 두고 앱 설정에서 라이트 선택 → 시계가 흰색(안 보임)으로 재현되는지 본다. 그다음 루트 `Stack` `screenOptions` 에 임시로 `statusBarStyle: 'dark'` 를 넣고, 채팅 목록 화면에서 시계가 검게 바뀌는지 본다. 바뀌지 않으면 중첩 Stack(`chats/_layout.tsx`)에도 넣어 본다. 어느 쪽도 안 되면 멈추고 사용자에게 보고한다.

- [ ] **Step 2: 구현.** 세 Stack 의 `screenOptions` 에 `statusBarStyle: colorScheme === 'dark' ? 'light' : 'dark'` 를 지정한다(각 레이아웃에서 `useColorScheme()` 호출). Step 1 에서 실제로 필요한 Stack 에만 넣는다 — 상위 옵션은 중첩 Stack 화면에 전달되지 않으므로 화면을 가진 Stack 에 둔다. `chats/_layout.tsx` 의 `viewer` 화면 옵션에 `statusBarStyle: 'light'` 를 추가한다. 루트의 `<StatusBar style="auto" />` 와 viewer 의 `<StatusBar style="light" />` 는 Android 를 위해 그대로 둔다.

- [ ] **Step 3: Quality gates.** Run: `yarn lint && yarn prettier` — Expected: 에러 없음.

- [ ] **Step 4: 시뮬레이터 확인.** 기기 다크/라이트 × 앱 라이트/다크/시스템 조합에서 채팅 목록·채팅방·설정 화면 상단 바가 대비되는지, 뷰어에서는 흰색이고 닫으면 원래 색으로 돌아오는지 확인.

- [ ] **Step 5: Commit**

```bash
git add src/app/_layout.tsx "src/app/(tabs)/chats/_layout.tsx" "src/app/(tabs)/settings/_layout.tsx"
git commit -m "fix: 설정한 테마에 맞춰 상단 바 색이 바뀌게 함"
```

### Task 2: 키보드가 올라오면 최신 메시지 보이기

**Files:**
- Modify: `src/domain/chat/components/MessageList.tsx` (`FlashList` props, handle 섹션)

**Interfaces:**
- Consumes: 기존 `atBottom` state, `listRef`, `reduceMotion`.
- Produces: 없음.

- [ ] **Step 1: 구현.** `handleLayout = ({ nativeEvent }: LayoutChangeEvent) => void` 를 handle 섹션에 추가하고 `FlashList` 에 `onLayout={handleLayout}` 으로 단다. 이전 높이는 `useRef<number>(0)` (`listHeightRef`) 에 둔다. 새 높이 < 이전 높이 이고 `atBottom` 이면 `listRef.current?.scrollToEnd({ animated: !reduceMotion })`. 매번 `listHeightRef.current` 를 갱신한다. 높이가 늘 때는 아무것도 하지 않는다. 한 줄 주석으로 why: 키보드·답장 바로 목록이 줄면 맨 아래를 보던 때만 끝까지 내린다.
  - `atBottom` 은 크기 변화 전 마지막 onScroll 값이다(크기 변화만으로는 onScroll 이 오지 않는다). Step 3 에서 오판이 보이면 `atBottom` 을 ref 로 미러링해 읽는다.

- [ ] **Step 2: Quality gates.** Run: `yarn lint && yarn prettier` — Expected: 에러 없음.

- [ ] **Step 3: 시뮬레이터 확인.** (iOS, 가능하면 Android) ① 맨 아래에서 입력창 탭 → 최신 메시지가 키보드 위에 보인다. ② 위로 올려 읽던 중 입력창 탭 → 위치 그대로. ③ 키보드 내림 → 튀지 않음. ④ 답장 바를 열 때 맨 아래였다면 최신 메시지가 가려지지 않는다. ⑤ light/dark 동일.

- [ ] **Step 4: Commit**

```bash
git add src/domain/chat/components/MessageList.tsx
git commit -m "fix: 맨 아래를 보던 중 키보드가 올라오면 최신 메시지가 보이게 함"
```
