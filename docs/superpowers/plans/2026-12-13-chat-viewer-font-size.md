# 채팅 개선 · 미디어 뷰어 · 글자 크기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iOS 전송 두 번 · 이전 메시지 미로딩 버그를 고치고, 로그아웃 확인 · 글자 크기 · 맨 아래로 버튼 · 뷰어(보낸 사람/파일 이름/쓸어 닫기/동영상 재생)를 데스크톱과 맞춘다.

**Architecture:** 순수 로직은 `src/utils/*.ts` 에 두고 `node --test` 로 검증한다. 글자 크기는 zustand persist 값 → 앱 루트에서 Tailwind `--text-*` 변수를 배율로 덮어쓴다. 뷰어는 기존 `chats/viewer.tsx` 를 사진+동영상 공용으로 넓히고, 쓸어 닫기는 gesture-handler + reanimated, 동영상은 `expo-video`.

**Tech Stack:** Expo 58, RN 0.88, NativeWind 5 rc / react-native-css 4 rc, Tailwind 4, FlashList 2.3, zustand, React Query, gesture-handler 3.3, reanimated 4.7, expo-video(신규).

**Spec:** `docs/superpowers/specs/2026-12-13-chat-viewer-font-size-design.md`

## Global Constraints

- 색은 Astryx 토큰(`src/app/global.css` `@theme`)만. raw hex 금지(테마 미리보기처럼 의도적으로 고정하는 곳 제외).
- 문구는 `src/shared/i18n/locales/{ko,en}.json` 에 ko/en 둘 다.
- 새 의존성은 `expo-video` 하나. `npx expo install expo-video` 로 설치(버전 핀은 Expo 가 정함). 네이티브 모듈이라 dev build 재빌드 필요.
- 글자 크기 단계: small 0.9 / default 1 / large 1.1 / xlarge 1.2 (사용자가 구현 중 1.25/1.5 → 1.1/1.2 로 변경). 탭 메뉴 글자 · 아바타 대체 글자는 앱 배율 · 시스템 글자 크기 모두 따르지 않는다. ko 작게/기본/크게/아주 크게, en Small/Default/Large/Extra large.
- 쓸어 닫기가 있어도 ✕ 닫기 버튼은 유지.
- 로그아웃 확인: 제목 ko "로그아웃할까요?" / en "Log out?", 버튼 취소(cancel)·로그아웃(destructive), 본문 없음.
- 맨 아래로 접근성 라벨 ko "맨 아래로" / en "Scroll to bottom", 새 메시지 알약 ko "새 메시지 {{n}}개" / en "{{n}} new messages".
- Quality gates(각 task 끝): `yarn test`, `yarn lint`, `yarn prettier`. UI task 는 iOS 시뮬레이터에서 light/dark · ko/en 확인.
- 커밋 prefix `feat/fix/build/test/docs/refactor`, 메시지 한국어, 브랜치 `feature/chat-viewer-font-size`.

## Review Focus

- 120% + 시스템 글자 최대에서 머리줄·탭바·RoomItem 배지·설정 타일 라벨이 잘리지 않는다 → Task 4/5 시뮬레이터 체크 항목.
- 확대한 사진을 위아래로 둘러봐도 닫히지 않는다 → Task 9 `shouldDismiss` 는 줌 상태와 무관하므로 제스처 `enabled` 조건을 시뮬레이터로 확인.
- 진행 막대를 끄는 중 쓸어 닫기 · 가로 넘기기가 일어나지 않는다 → Task 10 체크 항목.
- 업로드 중 · 실패한 동영상이 섞인 메시지에서 그리드 인덱스와 뷰어 인덱스가 같은 항목을 가리킨다 → Task 7 `viewerMedia` 테스트(UPLOADING 섞임).
- 맨 아래로 버튼이 키보드가 올라온 상태에서도 입력창 위에 보인다 → Task 6 체크 항목.

---

### Task 1: 전송 버튼 한 번에 보내기 (버그)

**Files:** 원인에 따라 결정 — 시작점 `src/domain/chat/components/Composer.tsx`, `src/app/(tabs)/chats/[roomId]/index.tsx`

- [ ] **Step 1:** `superpowers:systematic-debugging` 으로 진행. iOS 시뮬레이터(가능하면 실기기)에서 한글 키보드 · 영어 키보드 각각 "입력 → 전송 한 번 탭" 재현, 첫 탭에서 `onPress` 가 불리는지 / `canSend` 가 false 인지 로그로 확인.
- [ ] **Step 2:** 원인을 확인한 뒤 공유 코드에서 한 번 고친다. 원인이 순수 로직이면 `src/utils` 에 테스트를 남기고, 아니면 고치기 전후 재현 결과를 커밋 메시지에 적는다.
- [ ] **Step 3:** 한글 · 영어 · 답장 중 · 수정 중 각각 한 번 탭으로 보내지는지 확인. 보낸 뒤 입력창이 비고 키보드는 유지.
- [ ] **Step 4:** Quality gates 후 커밋 `fix: iOS 에서 전송 버튼을 한 번만 눌러도 보내지게 함`.

### Task 2: 위로 끝까지 올려도 이전 메시지를 못 불러옴 (버그)

**Files:** 시작점 `src/domain/chat/components/MessageList.tsx:141-145,222-229`, `src/domain/chat/queries/messages.tsx:96-118`

- [ ] **Step 1:** `superpowers:systematic-debugging`. PAGE_SIZE 보다 메시지가 많은 방에서 끝까지 올려 재현. `onStartReached` 호출 여부, 그때의 `hasMore/isLoadingMore/error`, 받은 페이지 길이, `pages` 변화를 로그로 확인. (FlashList 2 의 `onStartReached` 는 `maintainVisibleContentPosition` · 첫 페이지 길이 · `onStartReachedThreshold` 에 영향받는다.)
- [ ] **Step 2:** 원인을 한 번 고친다. 커서/페이지 계산이 원인이면 `src/utils/messages.ts` 로 빼고 `messages.test.ts` 에 테스트.
- [ ] **Step 3:** 확인: 끝까지 올리면 위 로딩 표시 → 이전 메시지가 위에 붙고 보던 메시지가 그 자리에 남는다; 여러 번 반복해 가장 오래된 메시지까지 도달하면 더 부르지 않는다; 네트워크를 끊고 실패 후 다시 아래로 갔다 올리면 다시 시도한다.
- [ ] **Step 4:** Quality gates 후 커밋 `fix: 위로 끝까지 올리면 이전 메시지를 불러오게 함`.

### Task 3: 로그아웃 확인

**Files:**
- Modify: `src/domain/settings/components/ProfileCard.tsx:81-88`
- Modify: `src/shared/i18n/locales/{ko,en}.json` (`settings.logoutConfirmTitle`)

- [ ] **Step 1:** i18n 키 `settings.logoutConfirmTitle` 추가 (ko "로그아웃할까요?", en "Log out?"). 취소는 기존 키가 있으면 재사용(`common`/`chat` 에서 grep), 없으면 `settings.cancel`.
- [ ] **Step 2:** 로그아웃 버튼 `onPress` → `Alert.alert(t('settings.logoutConfirmTitle'), undefined, [{ text: 취소, style: 'cancel' }, { text: t('settings.logout'), style: 'destructive', onPress: () => onLogout().catch(console.error) }])`.
- [ ] **Step 3:** 시뮬레이터: 취소 → 로그인 유지, 로그아웃 → 로그인 화면. ko/en.
- [ ] **Step 4:** 커밋 `feat: 로그아웃 전에 확인을 받음`.

### Task 4: 글자 크기 — 값 저장과 앱 전체 적용

**Files:**
- Create: `src/utils/fontScale.ts`, `src/utils/fontScale.test.ts`
- Modify: `src/domain/theme/store/theme.state.ts`, `src/domain/theme/store/slice.ts`
- Modify: `src/shared/store/rootStore.ts` (`partialize` 에 `fontSize`)
- Modify: `src/shared/providers/theme/ThemeProvider.tsx` (루트 변수 덮어쓰기)
- Modify: 숫자로 박은 글자 크기 — `src/app/(tabs)/chats/new.tsx`, `src/app/(tabs)/chats/[roomId]/members.tsx`, `src/shared/loaders/app/AnimateAppLoader.tsx`, `src/domain/chat/components/RoomItem.tsx`(2), `src/domain/chat/components/FileRow.tsx`, 그리고 `leading-4`/`leading-5` 를 쓰는 5개 파일

**Interfaces — Produces:**
- `type FontSize = 'small' | 'default' | 'large' | 'xlarge'`
- `FONT_SIZES: readonly FontSize[]` (위 순서), `FONT_SCALE: Record<FontSize, number>`
- `toFontSize(value: unknown): FontSize` — 모르는 값 → `'default'`
- `textVars(scale: number): Record<string, number>` — Tailwind `--text-{xs,sm,base,lg,xl,2xl}` 와 `--text-*--line-height` 를 배율 곱한 값
- store: `fontSize: FontSize`, `setFontSize(size: FontSize): void` (action type `'theme/setFontSize'`)
- hook: `useFontScale(): number` — 숫자 크기를 직접 쓰는 곳용 (`ThemeProvider.tsx` 에서 export 또는 `src/shared/hooks/useFontScale.ts`)

- [ ] **Step 1: 전제 확인(스파이크, 커밋 안 함).** `ThemeProvider` 의 자식을 `VariableContextProvider`(react-native-css)로 감싸 `--text-sm` 을 2배로 덮어쓰고 시뮬레이터에서 `text-sm` 글자가 즉시 커지는지 확인. 실제 `text-*` 의 기준 px(react-native-css rem=14 기준인지)도 이때 기록해 `textVars` 기준표로 쓴다. **안 되면 멈추고 사용자에게 보고**(스펙의 미확인 전제).
- [ ] **Step 2: 실패하는 테스트** `src/utils/fontScale.test.ts`:
  ```ts
  test('toFontSize keeps known values and falls back to default', () => {
    assert.equal(toFontSize('large'), 'large');
    assert.equal(toFontSize('huge'), 'default');
    assert.equal(toFontSize(undefined), 'default');
  });
  test('FONT_SCALE matches desktop steps', () => {
    assert.deepEqual(FONT_SCALE, { small: 0.9, default: 1, large: 1.25, xlarge: 1.5 });
  });
  test('textVars scales size and line height together', () => {
    const v = textVars(1.5);
    assert.equal(v['--text-sm'], BASE['--text-sm'] * 1.5);
    assert.equal(v['--text-sm--line-height'], BASE['--text-sm--line-height'] * 1.5);
    assert.deepEqual(textVars(1), BASE);
  });
  ```
  (`BASE` 는 Step 1 에서 기록한 기준표, `fontScale.ts` 에서 export)
- [ ] **Step 3:** `yarn test` → FAIL 확인, 구현, PASS 확인.
- [ ] **Step 4:** store 필드 + persist + `ThemeProvider` 에서 `textVars(FONT_SCALE[fontSize])` 적용. persist 복원 값은 `toFontSize` 로 거른다.
- [ ] **Step 5:** 숫자 크기 정리: `text-[Npx]` 6곳은 가까운 토큰(`text-xs` 등)으로 바꾸거나 `useFontScale()` 로 곱한다; `leading-4/5` 는 배율을 따르는 값(`text-*` 의 기본 line-height 를 쓰도록 제거하거나 상대값)으로. `RoomItem` 안 읽은 배지처럼 글자를 담는 고정 상자는 `min-h-*/min-w-*` 로 바꿔 함께 자라게(스펙 결정). `UserAvatar` 이니셜(`size * 0.42`)은 아바타 안이라 배율 적용 안 함.
- [ ] **Step 6:** 시뮬레이터 임시로 `xlarge` 지정 + iOS 접근성 글자 최대: 채팅 목록 · 채팅방 · 멤버 · 새 대화방 · 설정에서 잘림 없음. light/dark.
- [ ] **Step 7:** Quality gates 후 커밋 `feat: 글자 크기 배율을 저장하고 앱 전체 글자에 적용함`.

### Task 5: 글자 크기 — 설정 화면

**Files:**
- Create: `src/domain/settings/components/FontSizeOptions.tsx`
- Modify: `src/app/(tabs)/settings/index.tsx` (언어 섹션 아래)
- Modify: `src/shared/i18n/locales/{ko,en}.json` (`settings.fontSize`, `settings.fontSizes.{small,default,large,xlarge}`, `settings.fontSizeSample` "가"/"Aa", `settings.fontSizePreview`)

**Interfaces — Consumes:** Task 4 `FONT_SIZES`, `FONT_SCALE`, store `fontSize/setFontSize`; 기존 `OptionCard` (`ThemeOptions.tsx` export).

- [ ] **Step 1:** i18n 추가. 미리보기 문장(작성자 판단) ko "안녕하세요, 글자 크기를 미리 볼 수 있어요." / en "Hi there, this is how your messages will look."
- [ ] **Step 2:** `FontSizeOptions`: `ThemeOptions` 와 같은 카드(`bg-surface rounded-container p-4`). 위에 미리보기 말풍선(`bg-bubble-in rounded-container px-3 py-2`, 본문은 말풍선 본문과 같은 `text-sm`) — 루트 배율을 따르므로 선택 즉시 커진다. 아래 `radiogroup` + `OptionCard` 4개. 타일 안 "가" 는 `allowFontScaling={false}` + `style={{ fontSize: 14 * FONT_SCALE[size] }}` 로 단계 크기 고정. 라벨이 큰 글자에서 잘리면 `numberOfLines` 를 2 로.
- [ ] **Step 3:** 설정 화면에 `SectionHead label={t('settings.fontSize')}` + `<FontSizeOptions />` 를 언어 아래에.
- [ ] **Step 4:** 시뮬레이터: 탭하면 앱 전체 글자가 즉시 바뀌고 재실행 후 유지. VoiceOver 로 radio 선택 상태 읽힘. 120% · ko/en · light/dark 잘림 없음.
- [ ] **Step 5:** 커밋 `feat: 설정에 글자 크기 선택을 추가함`.

### Task 6: 맨 아래로 버튼 · 새 메시지 알약

**Files:**
- Modify: `src/utils/messages.ts`, `src/utils/messages.test.ts`
- Modify: `src/domain/chat/components/MessageList.tsx`
- Modify: `src/shared/i18n/locales/{ko,en}.json` (`chat.scrollToBottom`, `chat.newMessages`)

**Interfaces — Produces:** `countNewSince(ascending: ChatMessage[], anchorId: string | null, myId: string): number` — `anchorId` 보다 뒤(`compareMessageId > 0`)이고 `senderId !== myId` 인 메시지 수, `anchorId` null 이면 0.

- [ ] **Step 1: 실패하는 테스트**
  ```ts
  test('countNewSince counts others’ messages after the anchor', () => {
    const ms = [msg('01', 'a'), msg('02', 'me'), msg('03', 'b'), msg('04', 'b')];
    assert.equal(countNewSince(ms, '01', 'me'), 2);
    assert.equal(countNewSince(ms, '04', 'me'), 0);
    assert.equal(countNewSince(ms, null, 'me'), 0);
  });
  ```
  (`msg` 는 테스트 파일의 기존 메시지 팩토리를 쓰거나 같은 모양으로 작성)
- [ ] **Step 2:** FAIL → 구현 → PASS.
- [ ] **Step 3:** `MessageList`: `FlashList` 를 `View className="flex-1"` 로 감싸고, `atBottom` 이 false 가 되는 순간의 `newest?.id` 를 anchor 로 기억(ref/state), 다시 true 면 지움. `!atBottom` 일 때 목록 아래 가운데 절대 배치: `count === 0` 이면 둥근 버튼(`size-11` 이상 터치, `bg-surface border-divider` + 그림자, `chevronDown` 16), `count > 0` 이면 알약(`bg-accent text-on-accent`, `chat.newMessages`). 누르면 `listRef.current?.scrollToEnd({ animated: !reduceMotion })`. 나타남/사라짐은 reanimated `FadeIn/FadeOut`(reduceMotion 이면 생략).
- [ ] **Step 4:** 시뮬레이터: 위로 올리면 버튼, 다른 계정(MCP `send_chat_message` 또는 두 번째 기기)으로 메시지 보내면 알약 숫자 증가, 탭하면 맨 아래 + 사라짐. 키보드 올린 상태에서도 입력창 위에 보임.
- [ ] **Step 5:** 커밋 `feat: 채팅방에 맨 아래로 버튼과 새 메시지 알림을 추가함`.

### Task 7: 동영상 미리보기 (말풍선 격자)

**Files:**
- Create: `src/utils/viewer.ts`, `src/utils/viewer.test.ts`
- Create: `src/domain/chat/hooks/useVideoPreview.ts`
- Modify: `src/domain/chat/components/AttachmentGrid.tsx`, `src/domain/chat/components/AttachmentView.tsx`
- Modify: `package.json`/`yarn.lock` (expo-video), 필요 시 `app.config.ts` plugins

**Interfaces — Produces:**
- `viewerMedia(atts: Attachment[]): Attachment[]` — `status === 'COMPLETED'` 이고 `type` 이 IMAGE 또는 VIDEO, `compareMessageId(a.id, b.id)` 순. 그리드의 `onOpen(index)` 와 뷰어가 모두 이 목록 기준.
- `formatDuration(seconds: number): string` — `0:42`, `1:15`, `1:02:03`; 음수/NaN → `0:00`.
- `useVideoPreview(a: Attachment): { thumbnail: VideoThumbnail | null; duration: number | null; failed: boolean }`

- [ ] **Step 1: 실패하는 테스트**
  ```ts
  test('viewerMedia keeps completed photos and videos in registration order', () => {
    const atts = [att('03', 'VIDEO'), att('01', 'IMAGE'), att('02', 'IMAGE', 'UPLOADING'), att('04', 'FILE')];
    assert.deepEqual(viewerMedia(atts).map((a) => a.id), ['01', '03']);
  });
  test('formatDuration', () => {
    assert.equal(formatDuration(42), '0:42');
    assert.equal(formatDuration(75.6), '1:15');
    assert.equal(formatDuration(3723), '1:02:03');
    assert.equal(formatDuration(Number.NaN), '0:00');
  });
  ```
- [ ] **Step 2:** FAIL → 구현 → PASS. 뷰어(`chats/viewer.tsx`)의 `photos` 계산을 `viewerMedia` 로 교체(Task 8 에서 동영상 렌더 전까지는 IMAGE 만 그려도 인덱스는 이 목록 기준).
- [ ] **Step 3:** `npx expo install expo-video`, 커밋 `build: expo-video 추가`.
- [ ] **Step 4:** `useVideoPreview`: `expo-video` 플레이어로 `downloadUrl` 을 열어 `generateThumbnailsAsync(0)` 첫 장면과 `duration` 을 얻는다; 오류 시 `failed`. 언마운트 시 플레이어 해제. 캐시 방식은 구현자 판단(attachment id 기준 메모 권장).
- [ ] **Step 5:** `AttachmentView`: `images` 대신 `media = split.media`(사진+동영상), `files = split.files`. `AttachmentGrid` prop `images` → `media`, 동영상 칸은 썸네일(`expo-image` 로 `VideoThumbnail` 표시) + 가운데 `play` 아이콘 원(`bg-black/40`) + 오른쪽 아래 길이 라벨; `failed` 면 `FileRow` 배지 모양으로 대체. 업로드 중 표시는 이미지 칸과 동일. `onOpen` 인덱스는 `viewerMedia(source.attachments)` 안의 위치.
- [ ] **Step 6:** 시뮬레이터: 사진+동영상 섞인 메시지, 동영상만 있는 메시지, 업로드 중인 동영상. 탭하면 뷰어가 같은 항목에서 열림(동영상은 Task 10 전까지 빈 칸이어도 됨).
- [ ] **Step 7:** 커밋 `feat: 말풍선에 동영상 첫 장면과 길이를 보여 줌`.

### Task 8: 뷰어 — 보낸 사람 · 파일 이름 · 탭으로 숨기기

**Files:**
- Create: `src/domain/chat/components/ViewerOverlay.tsx`
- Modify: `src/app/(tabs)/chats/viewer.tsx`
- Modify: `src/shared/i18n/locales/{ko,en}.json` (필요 시)

**Interfaces — Produces:** `ViewerOverlay({ senderId, sentAt, filename, index, total, visible, onClose })` — 위: ✕(기존 `chat.closeViewer`) · `UserAvatar`(size 28) · 이름(`useUserSummary(senderId).summary?.username`, 없으면 `MessageGroup` 과 같은 대체) · 보낸 시각(`useTimeDict` 기반 기존 시간 포맷); 아래: `filename`(numberOfLines 1) · `total > 1` 이면 오른쪽 `chat.photoPosition`. 위아래 그라데이션은 이미 설치된 `expo-linear-gradient` 로.

- [ ] **Step 1:** 뷰어에서 기존 상단 바를 `ViewerOverlay` 로 교체. `message.senderId`, `parseServerDate(message.createdDate)`, `media[current].originalFilename`.
- [ ] **Step 2:** 화면 한 번 탭 → `visible` 토글(페이드). 탭은 `Gesture.Tap()` 으로 받아 줌 · 넘기기와 충돌하지 않게 `numberOfTaps(1)`.
- [ ] **Step 3:** 시뮬레이터: 긴 파일 이름 말줄임에도 "2 / 5" 가 보임, 밝은 사진에서도 흰 글자 읽힘, 120% 글자에서 잘림 없음, ko/en.
- [ ] **Step 4:** 커밋 `feat: 뷰어에 보낸 사람과 파일 이름을 보여 줌`.

### Task 9: 뷰어 — 아래로 쓸어서 닫기

**Files:**
- Modify: `src/utils/viewer.ts`, `src/utils/viewer.test.ts`
- Modify: `src/app/(tabs)/chats/viewer.tsx`, `src/app/(tabs)/chats/_layout.tsx` (presentation)

**Interfaces — Produces:** `shouldDismiss(dy: number, vy: number, height: number): boolean` — `dy > 0` 이고 (`dy > height * 0.15` 또는 `vy > 1000`).

- [ ] **Step 1: 실패하는 테스트**
  ```ts
  test('shouldDismiss: far enough or flung down, never up', () => {
    assert.equal(shouldDismiss(130, 0, 800), true);
    assert.equal(shouldDismiss(100, 0, 800), false);
    assert.equal(shouldDismiss(40, 1200, 800), true);
    assert.equal(shouldDismiss(-200, -1500, 800), false);
  });
  ```
- [ ] **Step 2:** FAIL → 구현 → PASS.
- [ ] **Step 3:** 뷰어 루트를 `GestureDetector`(Pan, `activeOffsetY([-10, 10])`, `failOffsetX([-10, 10])`)로 감싼다. `translateY` shared value 로 내용 이동, 배경 `opacity = 1 - min(dy/height, 1) * 0.8`, 끄는 동안 overlay 숨김. 손 뗄 때 `shouldDismiss` → `router.back()`(배경 0 으로 애니메이션 후), 아니면 spring 으로 복귀. `enabled` = 현재 항목 줌 1 (ScrollView `onScroll` 의 `zoomScale` 로 추적) && 진행 막대 조작 중 아님(Task 10 의 `scrubbing`).
- [ ] **Step 4:** 뒤 채팅방이 비치도록 `_layout.tsx` 의 viewer 를 `presentation: 'transparentModal'` 로, 배경은 뷰어 자체 검정 레이어가 그린다. 열기 페이드가 기존과 같게 보이는지 확인.
- [ ] **Step 5:** 시뮬레이터: 조금 끌었다 놓으면 복귀, 충분히/빠르게 내리면 닫힘, 위로는 안 닫힘, 가로 넘기기 정상, 확대 후 상하 이동해도 안 닫힘, ✕ 버튼 동작. reduceMotion 이면 복귀/닫힘 애니메이션 생략.
- [ ] **Step 6:** 커밋 `feat: 뷰어를 아래로 쓸어서 닫을 수 있게 함`.

### Task 10: 뷰어 — 동영상 재생과 컨트롤

**Files:**
- Create: `src/domain/chat/components/ViewerVideo.tsx`, `src/domain/chat/components/VideoControls.tsx`
- Modify: `src/app/(tabs)/chats/viewer.tsx`
- Modify: `src/shared/i18n/locales/{ko,en}.json` (`chat.play` 재생/Play, `chat.pause` 일시정지/Pause, `chat.seek` 재생 위치/Playback position)

**Interfaces:**
- Consumes: Task 7 `formatDuration`, `viewerMedia`; Task 8 `visible`; Task 9 `enabled` 조건.
- Produces: `ViewerVideo({ attachment, active, controlsVisible, onScrubbingChange })` — `active` 가 false 가 되면 일시정지. `onScrubbingChange(boolean)` 로 뷰어가 쓸어 닫기 · 가로 넘기기(`FlatList scrollEnabled`)를 막는다.

- [ ] **Step 1:** `ViewerVideo`: `useVideoPlayer(downloadUrl)` + `VideoView`(`nativeControls={false}`, `contentFit="contain"`). 처음 멈춤. 끝나면 0 으로 돌아가 멈춤(`playToEnd` 이벤트). 확대 ScrollView 로 감싸지 않음.
- [ ] **Step 2:** `VideoControls`: 가운데 큰 ▶/❚❚ 원 버튼(`play`/`pause`, `bg-black/40`, 44pt 이상), 아래 줄 ▶/❚❚ · 진행 막대(Pan 제스처로 끌기, 끄는 동안 `onScrubbingChange(true)`) · `formatDuration(현재) / formatDuration(길이)` (`tabular-nums`). 진행 막대는 `accessibilityRole="adjustable"` + `accessibilityActions` increment/decrement(±5초). 현재 시간은 `timeUpdate` 이벤트(`player.timeUpdateEventInterval = 0.25`).
- [ ] **Step 3:** 뷰어: 현재 항목이 VIDEO 면 `ViewerVideo`, 아니면 기존 줌 이미지. 옆으로 넘기면 이전 동영상 정지. 컨트롤 표시는 Task 8 의 `visible` 과 함께.
- [ ] **Step 4:** 시뮬레이터: 재생/일시정지, 막대 끌기 중 닫힘·넘김 없음, 끝까지 재생 후 첫 장면 정지, 넘기면 정지, 쓸어 닫기 동작, VoiceOver 로 막대 조절, 120% 글자에서 시간 표시 잘림 없음.
- [ ] **Step 5:** 커밋 `feat: 뷰어에서 동영상을 재생하고 조작할 수 있게 함`.

### Task 11: 브랜치 마무리 전 UI 리뷰

- [ ] **Step 1:** 브랜치 전체 코드 리뷰(`superpowers:requesting-code-review`) 후, `git diff main...HEAD --name-only` 로 바뀐 UI 파일 나열.
- [ ] **Step 2:** `better-interface` 스킬을 바뀐 화면(채팅방 · 뷰어 · 설정 · 채팅 목록 배지)으로 한정해 실행. HIGH 는 수정하되, 모습(토큰 · 색 · 레이아웃 · 문구)을 바꾸는 HIGH 는 먼저 사용자에게 묻는다. 나머지는 보고만.
- [ ] **Step 3:** Quality gates 재실행, light/dark · ko/en 재확인 후 `superpowers:finishing-a-development-branch`.
