# keyflow-talk 모바일 채팅 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 템플릿 Expo 앱을 KeyFlow OAuth 로그인 + 데스크톱 keyflow-talk 와 호환되는 모바일 채팅 앱(방 목록·대화·첨부·방 관리·설정)으로 만든다.

**Architecture:** 데스크톱 앱(`/Users/hwpark/Documents/rust-workspace/keyflow-talk-app`, 이하 **DESK**)의 채팅 로직은 순수 TS(`src/utils/*`, `src/domain/chat/{queries,store}`)이고 Rust 와는 `src/domain/chat/apis/chat.ts` 하나로만 통신한다. 그 API 파일을 `ky` 구현으로 바꾸고, Rust 의 STOMP(`src-tauri/src/domain/chat/realtime.rs`)를 `@stomp/stompjs` 로 바꾸면 utils·쿼리·스토어는 거의 그대로 옮겨진다. UI 는 DESK 컴포넌트를 React Native + NativeWind 로 다시 쓴다.

**Tech Stack:** Expo SDK 58, expo-router, NativeWind 5, React Query 5, zustand 5(immer, persist), ky 2, i18next, `@stomp/stompjs` 7, react-native-svg, @shopify/flash-list, Node 26 내장 테스트 러너(`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-12-keyflow-talk-mobile-chat-design.md` (목업: 같은 이름 폴더의 `chat-mockup.html`, `settings-mockup.html`, `profile-card-mockup.html`)

## Global Constraints

- 브랜치 `feature/chat-function` 에서 작업. 커밋 prefix `feat/refactor/fix/build/docs/test`. push 하지 않는다.
- `.env`, `.env.local`, `google-services.json`, `GoogleService-Info.plist` 는 수정·커밋 금지.
- REST: `EXPO_PUBLIC_API_HOST`(= `https://auth.keyflow-dev.com`) + 경로 `api/v1/...`. WS: `wss://auth.keyflow-dev.com/api/v1/ws`.
- OAuth scope: `openid profile users:read:summary`.
- 앱 정체성: name/slug `keyflow-talk`, scheme `com.malgn.keyflow-talk`, iOS bundle `com.malgn.keyflow-talk`, Android package `com.malgn.keyflowtalk`, redirect `com.malgn.keyflow-talk://oauth/callback`, post-logout `com.malgn.keyflow-talk://login`.
- 데스크톱 데이터 호환: `metadata.replyTo`, `metadata.clientId`, `metadata.link`(DESK `withLink`), FILE 메시지의 파일 수 메타(DESK `fileCounts`) 형식을 DESK 와 동일하게 쓴다.
- 푸시는 비목표: `src/domain/notifications/**`, `NotificationProvider`, `AuthProvider` 의 provider 삭제 코드는 건드리지 않는다.
- 스타일은 NativeWind 클래스 + `dark:` 변형, Astryx 토큰(`docs/design/astryx-design.md`). 모든 문구는 `src/shared/i18n/locales/{ko,en}.json`.
- 품질 게이트(매 UI 태스크 끝): `yarn test`, `yarn lint`, `yarn prettier`, iOS 시뮬레이터에서 light/dark × ko/en 확인.
- **테스트 러너 변경(스펙 §5.9 대비)**: `jest-expo` 대신 DESK 와 같은 `node --test` 를 쓴다. DESK 테스트가 `node:test` 로 쓰여 있어 그대로 옮겨지고 의존성이 늘지 않는다. 테스트 대상 파일은 런타임 import 에 `@/` 별칭을 쓰지 않는다(타입 import 는 허용 — 실행 시 지워진다).

## Review Focus

1. **앱이 백그라운드에 갔다 돌아옴** — 소켓 재연결 후 열린 방의 놓친 메시지가 보이고 방 목록 안 읽은 수가 맞아야 한다. → Task 6 의 `nextSocketAction` 테스트 + Task 13 수동 확인.
2. **액세스 토큰 만료 중 요청** — 401 이면 갱신 후 한 번만 재시도, 갱신도 실패하면 로그아웃(무한 루프 없음). → Task 3 테스트.
3. **데스크톱이 쓴 답장/메타데이터가 모양이 다름** — 깨지지 않고 인용 없이 본문만 표시. → Task 1 에 옮긴 DESK `reply.test.ts` 의 off-shape 케이스.
4. **고정한 방에서 나갔거나 강퇴됨** — 고정 목록에서 조용히 빠지고 목록이 깨지지 않음. → Task 5 `prunePinned` 테스트.
5. **첨부 중 일부 파일 업로드 실패** — 실패한 첨부만 삭제되고 메시지는 남으며 "전송 실패 · 다시 시도" 가 뜬다. → Task 10 `uploadFiles` 테스트.

---

### Task 1: 테스트 러너 + DESK 순수 유틸 이식

**Files:**
- Modify: `package.json` (scripts `"test": "node --test \"src/**/*.test.ts\""`), `tsconfig.json` (`compilerOptions.allowImportingTsExtensions: true`)
- Create: `src/domain/chat/apis/chat.dto.ts` (DESK 동명 파일에서 `DroppedPath`, `LinkPreview`, `ToastPayload`, `AttachmentQuery` 제거. `ChatMessage.localPaths` → `localFiles?: LocalFile[]`)
- Modify: `src/shared/api/common.dto.ts` — `type Paged<T> = PagedModel<T>` export 추가
- Create (DESK `src/utils/` 에서 복사, 테스트 포함): `src/utils/{relativeTime,dayDivider,messages,reply,members,groupMessages,rooms,links,attachments,typing}.ts` 와 각 `.test.ts`

**Interfaces:**
- Produces: DESK 와 같은 이름·시그니처의 유틸 전부. 아래만 바뀐다:
  - `LocalFile = { uri: string; name: string; size: number; mimeType: string }` (`chat.dto.ts`)
  - `relativeTime.ts`: `Dict` import 대신 `export interface TimeDict { justNow: string; minutesAgo(n: number): string; hoursAgo(n: number): string; daysAgo(n: number): string; weekdays: readonly string[] }`
  - `messages.ts`: `isForbiddenOrGone(err: unknown): boolean` — `err` 가 `{ response: { status: 403 | 404 } }` 모양이면 true (ky `HTTPError` 를 import 하지 않고 모양으로 판단)
  - `attachments.ts`: `optimisticFileMessage(...)` 는 `localPaths` 대신 `files: LocalFile[]` 를 받는다. `splitDropped`, `Zipping`, `MAX_PASTE_BYTES`, `uploadFailedNames` 제거
  - `rooms.ts`: `dockBadge`, `ROOM_SEARCH_ID`, `stepIndex`, `shouldDeselect` 제거

- [ ] **Step 1:** 스크립트·tsconfig 변경 후 DESK 테스트 파일들을 먼저 복사하고 `yarn test` 실행 → 모듈 없음으로 FAIL 확인
- [ ] **Step 2:** 유틸 파일 복사·위 변경 적용. 제거한 함수의 테스트 케이스도 함께 지운다. `isForbiddenOrGone` 테스트는 `{ response: { status: 404 } }` → true, `{ response: { status: 500 } }` → false, `new Error('x')` → false 로 바꾼다
- [ ] **Step 3:** `yarn test` → 전부 PASS. `yarn lint` 통과(`.ts` 확장자 import 로 lint 가 실패하면 해당 규칙을 `src/utils/**` 에만 끄는 override 를 `eslint.config.mjs` 에 추가)
- [ ] **Step 4:** Commit `test: 데스크톱 채팅 유틸과 테스트 이식`

### Task 2: 앱 정체성 + OAuth 설정

**Files:**
- Modify: `app.config.ts` (name, slug, scheme, bundleIdentifier, package — Global Constraints 값), `package.json` `name`
- Modify: `src/shared/providers/auth/AuthProvider.tsx` — `redirectUri` path `oauth/callback`, fallback scheme 제거(항상 config scheme)
- Modify: `src/app/login.tsx` — scopes `['openid','profile','users:read:summary']`, 앱 이름 문구 i18n(`login.title` = "keyflow-talk")
- Move: `src/app/callback.tsx` → `src/app/oauth/callback.tsx`; `src/app/_layout.tsx` 의 `<Stack.Screen name="callback" />` → `"oauth/callback"`
- Modify: `src/shared/store/rootStore.ts` persist/devtools name `keyflow-talk`

- [ ] **Step 1:** 변경 적용
- [ ] **Step 2: 사용자 확인 게이트** — 인증 서버 client 에 redirect URI·post-logout URI·`users:read:summary` 가 등록됐는지 사용자에게 묻고 답을 기다린다
- [ ] **Step 3:** `npx expo prebuild --clean` 후 `yarn ios`. 로그인 → 탭 진입, 로그아웃 → 로그인 화면 복귀 확인. `googleServicesFile` 때문에 Android 빌드가 막히면 멈추고 사용자에게 묻는다
- [ ] **Step 4:** Commit `build: 앱 이름과 OAuth 설정을 keyflow-talk 으로 변경`

### Task 3: 인증된 ky 인스턴스 (bearer + 401 재시도)

**Files:**
- Create: `src/shared/api/authHooks.ts`, Test: `src/shared/api/authHooks.test.ts`
- Modify: `src/shared/api/index.ts` (hooks 연결), `src/shared/providers/auth/AuthProvider.tsx` (핸들러 등록, refresh 가 새 토큰을 반환하도록)

**Interfaces:**
- Produces:
  - `authHooks.ts`: `export interface AuthHandlers { getAccessToken(): string; refreshAccessToken(): Promise<string> }`, `export function setAuthHandlers(h: AuthHandlers | null): void`, `export function createAuthHooks(get: () => AuthHandlers | null): { beforeRequest: BeforeRequestHook[]; afterResponse: AfterResponseHook[] }`
  - 동작: beforeRequest — `Authorization` 헤더가 없을 때만 `Bearer <getAccessToken()>` 설정(기존 API 함수의 명시 헤더 유지). afterResponse — `status === 401 && retryCount === 0` 이면 `refreshAccessToken()` 후 새 헤더로 `ky.retry({ request })`. 동시 401 은 진행 중인 refresh Promise 하나를 공유
  - `AuthProvider` 는 마운트 시 `setAuthHandlers({ getAccessToken: () => accessTokenRef.current, refreshAccessToken })` 등록, 언마운트/로그아웃 시 `null`. `refreshAccessToken` 실패 시 기존처럼 `handleLogout()` 후 throw
- 기존 `api` default export 는 그대로 쓴다 (채팅 API 가 사용)

- [ ] **Step 1: 실패 테스트** — `ky.create({ fetch: fakeFetch, hooks: createAuthHooks(() => handlers) })` 로:
  - `test('bearer 헤더를 붙인다')`: fakeFetch 가 받은 `Authorization === 'Bearer t1'`
  - `test('401 이면 한 번 갱신 후 새 토큰으로 재시도')`: 첫 응답 401, 두 번째 200 → refresh 호출 1회, 두 번째 요청 헤더 `Bearer t2`
  - `test('재시도도 401 이면 실패하고 더 갱신하지 않는다')`: 두 응답 모두 401 → `HTTPError` reject, refresh 1회
  - `test('동시 401 은 갱신을 공유')`: 두 요청 동시 401 → refresh 1회
  - `test('명시 Authorization 은 덮지 않는다')`
- [ ] **Step 2:** `yarn test` → FAIL
- [ ] **Step 3:** 구현 + `index.ts`·`AuthProvider` 연결
- [ ] **Step 4:** `yarn test` PASS, 시뮬레이터에서 로그인 상태로 앱 재시작해 기존 화면 정상
- [ ] **Step 5:** Commit `feat: 공유 API 에 토큰 자동 첨부와 401 재시도 추가`

### Task 4: 채팅·사용자 REST API

**Files:**
- Create: `src/domain/chat/apis/chat.ts`, `src/domain/users/apis/userSummary.ts` (+ dto 확장), Modify: `src/domain/users/apis/users.dto.ts`

**Interfaces:**
- Produces (`chat.ts`, 모두 `api` 사용, 토큰 인자 없음). 이름·인자·반환은 DESK `src/domain/chat/apis/chat.ts` 와 동일하고, 각 엔드포인트의 쿼리 파라미터(page size 등)는 DESK `src-tauri/src/domain/chat/mod.rs` 를 따른다:
  `listRooms(title: string | null, page = 0): Promise<Paged<ChatRoom>>`, `getRoom(id)`, `createRoom(title, description = null)`, `updateRoom(id, title, description)`, `deleteRoom(id)`, `listMessages(roomId, cursor: string | null, size: number): Promise<ChatMessage[]>`, `getMessage(roomId, id)`, `sendMessage(roomId, req: SendMessage)`, `updateMessage(roomId, id, contents, metadata)`, `deleteMessage(roomId, id)`, `listMembers(roomId)`, `inviteMember(roomId, userId)`, `updateMember(roomId, id, muted)`, `markRead(roomId, memberId, messageId)`, `sendTyping(roomId, memberId, typing)`, `getUnread(roomId, memberId): Promise<number>`, `kickMember(roomId, id)`, `leaveRoom(roomId, memberId)`, `registerAttachment(roomId, messageId, req: RegisterAttachment): Promise<{ attachment: Attachment; uploadUrl: string }>` (응답 스키마 `schema-chat-room-message-attachment-upload-response` 에 맞춤), `completeAttachment(roomId, messageId, id)`, `deleteAttachment(roomId, messageId, id)`, `getAttachment(roomId, messageId, id): Promise<Attachment>`
- `userSummary.ts`: `getUserSummary(id: string): Promise<UserSummary>` (`api/v1/users/{id}/summary`), `searchUsers(username: string, page = 0): Promise<Paged<UserSummary>>` (`api/v1/users/summaries`), `avatarUrl(id: string): string` (`${EXPO_PUBLIC_API_HOST}/api/v1/users/{id}/avatar`). `UserSummary` 는 DESK `src/domain/user/apis/user.dto.ts` 복사
- `users.dto.ts` `UserDetail` 에 `position?: { id: string; name: string; description?: string } | null`, `groups?: { id: string; isLeader: boolean; description?: string; group: { id: string; name: string } }[]` 추가

- [ ] **Step 1:** 구현 (응답 날짜 파싱 없음 — 문자열 그대로, DESK 와 동일)
- [ ] **Step 2:** 개발 중 임시 확인: 시뮬레이터 콘솔에서 `listRooms(null)` 1회 호출 결과 로그 확인 후 확인 코드 제거
- [ ] **Step 3:** `yarn lint` 통과, Commit `feat: 채팅과 사용자 요약 API 추가`

### Task 5: 채팅 스토어 + 쿼리 훅 이식

**Files:**
- Create: `src/domain/chat/store/{chat.state.ts,slice.ts}`, `src/domain/chat/queries/{rooms,messages,members,pins}.tsx`, `src/domain/users/queries/userSummary.tsx`
- Create: `src/utils/pins.ts`, Test: `src/utils/pins.test.ts`
- Modify: `src/shared/store/rootStore.ts` (슬라이스 추가, persist `partialize` 에 `pinnedRoomIds` 추가)

**Interfaces:**
- Consumes: Task 1 유틸, Task 4 API
- Produces:
  - 슬라이스 상태(DESK `chat.state.ts` 의 부분집합): `selectedRoomId`, `editingMessageId`, `connection: ConnectionState`, `uploads: UploadProgressMap`, `drafts`, `replies`, `typing`, `pinnedRoomIds: string[]` 와 액션 `selectRoom`, `setEditing`, `setConnection`, `setUploadProgress`, `clearUpload`, `setDraft`, `setReply`, `setTyping`, `clearTyping`, `setRoomPinned(roomId: string, pinned: boolean)`, `prunePinned(ids: string[])`, `resetChat`(pinnedRoomIds 는 유지 — 기기 설정). action type 은 `chat/<action>`
  - `pins.ts`: `togglePin(ids: string[], roomId: string, pinned: boolean): string[]`(중복 없이 앞에 추가/제거), `prunePinned(ids: string[], goneIds: string[]): string[]`
  - 쿼리: DESK 의 `rooms.tsx`, `messages.tsx`, `members.tsx` 를 옮긴다(키 `['chat', ...]` 동일). 바뀌는 점만: `useI18n` → `useTranslation`, 데스크톱 전용(`setRoomMeta`, `setDockBadge`, 창 포커스) 제거, `useWindowFocused()` → `AppState` 가 `'active'` 인지. `pins.tsx` 는 Rust 대신 스토어: `usePinnedRoomIds(): string[]`, `useSetRoomPinned(): (roomId, pinned) => void`. 고정 방 조회(`getRoom`)가 403/404(`isForbiddenOrGone`)면 `prunePinned`
  - `useUserSummary(id)`, `useUserSummaries(ids)`, `useUserSearch(username)` — DESK `src/domain/user/queries/user.tsx` 이식
  - 내 사용자 id: `userinfo.sub` (`useStore(s => s.userinfo)`)

- [ ] **Step 1: 실패 테스트** — `pins.test.ts`: `togglePin(['a'], 'b', true)` → `['b','a']`; `togglePin(['a','b'], 'a', true)` → `['a','b']`(그대로); `togglePin(['a','b'], 'a', false)` → `['b']`; `prunePinned(['a','b','c'], ['b'])` → `['a','c']`
- [ ] **Step 2:** `yarn test` FAIL → 구현 → PASS
- [ ] **Step 3:** 스토어·쿼리 이식, `yarn lint` 통과
- [ ] **Step 4:** Commit `feat: 채팅 스토어와 쿼리 훅 이식`

### Task 6: 실시간 (STOMP)

**Files:**
- Modify: `package.json` (`yarn add @stomp/stompjs`)
- Create: `src/domain/chat/realtime/socket.ts`, `src/domain/chat/realtime/events.ts`, Test: `src/domain/chat/realtime/events.test.ts`
- Create: `src/domain/chat/queries/realtime.tsx` (DESK 동명 파일 이식), Modify: `src/app/(tabs)/_layout.tsx`(로그인 영역에서 `useChatEvents()` 1회 마운트)

**Interfaces:**
- Produces:
  - `socket.ts`: `createChatSocket(opts: { getToken(): string; refreshToken(): Promise<string>; onState(s: ConnectionState): void }): ChatSocket`; `ChatSocket = { start(): void; stop(): void; subscribe(destination: string, onMessage: (body: unknown) => void): () => void }`. `@stomp/stompjs` `Client` 설정: `brokerURL: 'wss://auth.keyflow-dev.com/api/v1/ws'`, `forceBinaryWSFrames: true`, `appendMissingNULLonIncoming: true`(RN 필수), `heartbeatIncoming/Outgoing: 10000`, `reconnectDelay` 1s→30s 지수 백오프(DESK 와 동일), `beforeConnect` 에서 `connectHeaders = { Authorization: 'Bearer ' + getToken() }`. STOMP ERROR 프레임을 받으면 다음 연결 전에 `refreshToken()`. 구독은 내부 Map 에 보관하고 재연결 시 다시 등록
  - `events.ts` (`@/` 런타임 import 금지):
    - `queueEvent(room: ChatRoom): { kind: 'message'; message: ChatMessage } | { kind: 'invite'; room: ChatRoom }` — `lastMessage` 있으면 message
    - `roomTopics(roomId: string): { messages: string; members: string }` → `/topic/rooms/{id}`, `/topic/rooms/{id}/members`
    - `userQueue(sub: string): string` → `/users/{sub}/queue`
    - `nextSocketAction(prev: AppStateStatus, next: AppStateStatus): 'start' | 'stop' | null` — `active` 진입 → start, `active` 이탈(`background`·`inactive`) → stop, 그 외 null
  - `useChatEvents()`: 로그인 상태일 때 소켓 start, 항상 `userQueue(sub)` 구독, `selectedRoomId` 의 두 토픽만 구독(DESK 와 동일). 핸들러는 DESK 그대로(`applyServerMessage`, `applyMemberEvent`, typing, 초대 시 `['chat','rooms']` invalidate). `connected` 에 도달할 때마다 DESK `CATCH_UP_KEYS` invalidate. `AppState` 변화는 `nextSocketAction` 으로 start/stop. 로그아웃 시 stop

- [ ] **Step 1: 실패 테스트** — `events.test.ts`: `queueEvent({...room, lastMessage: msg})` → `{kind:'message', message: msg}`; `lastMessage: null` → invite; `roomTopics('7')`, `userQueue('u1')` 값; `nextSocketAction('active','background')==='stop'`, `('background','active')==='start'`, `('inactive','active')==='start'`, `('background','inactive')===null`
- [ ] **Step 2:** FAIL → 구현 → PASS
- [ ] **Step 3:** 시뮬레이터: 데스크톱 앱(또는 Keyflow MCP `send_chat_message`)으로 메시지를 보내 모바일 캐시에 들어오는지 콘솔 확인. 홈으로 나갔다 돌아온 뒤에도 수신되는지 확인
- [ ] **Step 4:** Commit `feat: STOMP 실시간 수신 연결`

### Task 7: 공용 UI 기반 (토큰·아이콘·섹션 헤드·아바타)

**Files:**
- Modify: `src/app/global.css` — ontime `src/app/global.css` 의 status 토큰(info/success/warning/error 와 `-muted`, `-text`) 복사, 추가 토큰 `--color-bubble-in: #0000000f` / dark `#ffffff1a`, `--color-slash: #919191` / dark `#525252`, `--color-muted: #6a6a6a` / dark `#9e9e9e`, `--radius-bubble: 20px`
- Create: `src/shared/components/icons/Icon.tsx` — DESK `src/shared/components/icons/Icon.tsx` 의 `PATHS` 그대로, `react-native-svg` 로 `stroke-width 1.8`, round cap/join. `Icon({ name, size = 16, color }: { name: IconName; size?: number; color: string })`
- Create: `src/shared/components/section/SectionHead.tsx` — `SectionHead({ label, sticky? }: { label: string })`: `/`(slash 색, regular) + label(semibold, 12px, tabular-nums) + `flex-1 h-px bg-divider` 선
- Create: `src/shared/components/avatar/UserAvatar.tsx` — ontime 동명 파일 이식, URL 은 `avatarUrl(id)` + `Authorization` 헤더(expo-image `source.headers`), 실패 시 이니셜
- Create: `src/shared/components/tabs/useTabBarSpace.ts` — ontime 동명 파일 이식

- [ ] **Step 1:** 구현
- [ ] **Step 2:** 임시로 Home 화면에 Icon 전 종류·SectionHead·UserAvatar 를 띄워 light/dark 확인 후 되돌림
- [ ] **Step 3:** lint/prettier, Commit `feat: 공용 아이콘·섹션 헤드·아바타 추가`

### Task 8: 탭 구성 + 방 목록 화면

**Files:**
- Modify: `src/shared/components/tabs/JsTabs.tsx` — 탭 `chats`(title `tabs.chats`, Ionicons `chatbubbles`/`chatbubbles-outline`), `settings`(`tabs.settings`, `settings`/`settings-outline`)
- Delete: `src/app/(tabs)/{(home),schedule,notification,profile}/`
- Create: `src/app/(tabs)/chats/_layout.tsx`(Stack), `src/app/(tabs)/chats/index.tsx`, `src/domain/chat/components/RoomItem.tsx`, `src/domain/chat/components/RoomActionsSheet.tsx`
- Modify: locales `tabs.*`, `chat.*`(DESK `src/shared/i18n/{ko,en}.ts` 의 `chat` 문구 중 쓰는 것만 이식)

**Interfaces:**
- Consumes: `useRooms(query)`(Task 5, DESK `buildRoomViews`/`roomListRows` 사용), `usePinnedRoomIds`, `useSetRoomPinned`, `SectionHead`, `UserAvatar`, `Icon`
- 화면(목업 v4 좌측): 제목 "채팅" + 우측 `messagePlus` 아이콘 버튼(→ `/chats/new`), 검색 필드(`search` 아이콘, 입력 300ms 디바운스 후 서버 검색), FlashList 로 `roomListRows` 렌더: section 행은 `SectionHead`(`chat.pinnedSection`/`chat.chatsSection`), room 행은 `RoomItem`(아바타 38, 제목, 상대 시간, 마지막 메시지 미리보기, `unreadBadge`, muted 면 `bellOff` 아이콘, 배지 흐리게). 탭하면 `/chats/[roomId]`. 길게 누르면 `RoomActionsSheet`(고정/고정 해제 `pin`, 알림 끄기/켜기 `bellOff`, 나가기). 하단 여백 `useTabBarSpace()`. 당겨서 새로고침, 끝에서 다음 페이지
- 빈 상태: `chat.emptyRooms`

- [ ] **Step 1:** 구현
- [ ] **Step 2:** 시뮬레이터: 고정/해제 시 섹션 이동, 고정 없음이면 "고정됨" 섹션 숨김, 검색, 안 읽은 배지, light/dark·ko/en
- [ ] **Step 3:** 게이트 실행, Commit `feat: 채팅 탭과 방 목록 화면`

### Task 9: 대화방 화면 (텍스트 메시지)

**Files:**
- Create: `src/app/(tabs)/chats/[roomId]/index.tsx`, `src/domain/chat/components/{MessageList,MessageGroup,MessageBubble,ReplyQuote,ReplyBar,ReadMarker,TypingIndicator,Composer,MessageActionsSheet,RoomHeader}.tsx`
- Modify: `src/shared/components/tabs/FloatingTabBar.tsx` — 포커스된 탭의 중첩 라우트(`getFocusedRouteNameFromRoute`)가 `index` 가 아니면 탭 바를 렌더하지 않는다(대화방·새 방·초대·멤버·viewer 에서 숨김)

**Interfaces:**
- Consumes: `useMessages`, `useSendMessage`, `useSendAttempts`, `useUpdateMessage`, `useDeleteMessage`, `useMarkRead`, `membersQuery`, 스토어 `selectRoom`/`setReply`/`setDraft`/`setEditing`/typing, 유틸 `groupMessages`, `toDaySections`, `withDrafts`, `unreadCount`, `relativeTime`, `dayDividerLabel`, `createTypingSender`, `activeTypers`, `firstUnreadId`
- DESK 동명 컴포넌트를 RN 으로 다시 쓴다. 스펙 §5.6 수치: 말풍선 `rounded-bubble`, 꼬리 4px(상대 = 묶음 첫 말풍선 `rounded-tl-[4px]`, 나 = 마지막 `rounded-br-[4px]`), 상대 `bg-bubble-in`, 나 `bg-accent text-on-accent`, 삭제 `italic text-muted`, 본문 14px/20, 아바타 28. 시간·안 읽은 수 열은 말풍선 옆 하단. `(수정됨)` = `isEdited`. 실패 시 "전송 실패 / 다시 시도" 버튼(`retryMessage`)
- 날짜 구분: `SectionHead` 에 `dayDividerLabel(date, t('time.weekdays', {returnObjects:true}))`, 섹션 헤더 sticky (FlashList `stickyHeaderIndices` 또는 inverted 리스트에서 상단 오버레이 — 구현자 선택)
- 열 때 `selectRoom(roomId)`, 닫을 때 `selectRoom(null)`. 화면이 보이는 동안 최신 메시지 기준 `useMarkRead`
- Composer: 데스크톱 Composer 모양 — `rounded-[24px] border border-divider bg-surface` + 약한 그림자, 위 여러 줄 TextInput(최대 6줄), 아래 행 좌측 첨부 버튼(`paperclip`, 40pt, Task 10 에서 연결), 우측 원형 전송(`send`, 40pt, `bg-accent`, 빈 입력이면 opacity 40%·disabled). 입력 중 `createTypingSender` 로 typing 전송. 답장 중이면 위에 `ReplyBar`. 수정 모드면 입력에 기존 본문 + 취소
- 길게 누르기 → `MessageActionsSheet`: 답장(`canReply`), 복사(expo-clipboard), 수정(`canEdit`), 삭제(`canDelete`, 확인 Alert)
- `KeyboardAvoidingView`(iOS `padding`) 또는 동등 처리, 안전 영역 하단

- [ ] **Step 1:** 구현
- [ ] **Step 2:** 시뮬레이터 + 데스크톱 앱으로 교차 확인: 모바일→데스크톱 답장 인용 표시, 데스크톱→모바일 답장·수정·삭제 반영, 안 읽은 수 감소, 입력 중 표시, 날짜 구분선, 오프라인에서 전송 실패 후 다시 시도
- [ ] **Step 3:** 게이트, Commit `feat: 대화방 화면과 텍스트 메시지`

### Task 10: 첨부 보내기·보기

**Files:**
- Modify: `package.json` — `npx expo install expo-image-picker expo-document-picker expo-sharing` (expo-file-system 은 이미 설치), `app.config.ts` 에 image-picker 권한 문구 plugin
- Create: `src/domain/chat/apis/upload.ts`, Test: `src/domain/chat/apis/upload.test.ts`
- Create: `src/domain/chat/queries/attachments.tsx`, `src/domain/chat/components/{AttachmentPicker,AttachmentView,AttachmentGrid,FileRow}.tsx`, `src/app/(tabs)/chats/viewer.tsx`(이미지 전체 화면, 핀치 줌은 선택)

**Interfaces:**
- `upload.ts` (`@/` 런타임 import 금지 — API 함수는 인자로 주입):
  `uploadFiles(deps: { register(file: LocalFile): Promise<{ attachment: Attachment; uploadUrl: string }>; put(uploadUrl: string, file: LocalFile, onProgress: (sent: number, total: number) => void): Promise<void>; complete(attachmentId: string): Promise<void>; remove(attachmentId: string): Promise<void> }, files: LocalFile[], onProgress: (index: number, attachmentId: string, sent: number, total: number) => void): Promise<{ failed: string[] }>` — 파일마다 register → put → complete, 실패하면 그 첨부 `remove` 후 이름을 `failed` 에 담고 다음 파일 계속 (DESK `upload.rs` 와 동일). 실제 `put` 은 `expo-file-system` 업로드로 presigned URL 에 **토큰 없이** PUT, `Content-Type: file.mimeType`
- `useSendFiles(roomId)`: DESK `useSendMessage` 의 FILE 분기 이식 — `optimisticFileMessage` → `sendMessage(FILE, metadata 파일 수)` → `uploadFiles`. `failed.length > 0` 이면 메시지를 failed 로 표시(다시 시도 시 실패한 파일만 재업로드)
- `AttachmentPicker`: 첨부 버튼 → 액션 시트(사진 보관함 / 카메라 / 파일). 선택 결과를 `LocalFile[]` 로 변환, `isTooLarge`·`MAX_FILE_COUNT` 검사
- 보기: `splitAttachments` 로 이미지 그리드(`gridLayout`) + 파일 행(`fileBadge`, `formatBytes`). VIDEO 는 파일 행. 이미지 탭 → `viewer`; 파일 탭 → `getAttachment` 로 새 `downloadUrl` 받아 `expo-file-system` 으로 캐시에 내려받고 `expo-sharing` 공유 시트. 업로드 중 진행률은 `uploadPercent`

- [ ] **Step 1: 실패 테스트** — 가짜 deps 로:
  - `test('모든 파일을 순서대로 register→put→complete')`: 호출 순서 기록 비교
  - `test('중간 파일 실패 시 그 첨부만 삭제하고 나머지는 계속')`: 2번째 put reject → `remove('a2')` 1회, 3번째 complete 호출됨, 결과 `failed: ['b.pdf']`
  - `test('register 실패면 remove 없이 failed 에 이름')`
- [ ] **Step 2:** FAIL → 구현 → PASS
- [ ] **Step 3:** 시뮬레이터: 사진 2장 + PDF 1개 전송 → 데스크톱에서 보임, 데스크톱이 보낸 이미지/파일을 모바일에서 보기·공유
- [ ] **Step 4:** 게이트, Commit `feat: 첨부 보내기와 보기`

### Task 11: 방 관리 (새 방·초대·멤버·나가기·알림)

**Files:**
- Create: `src/app/(tabs)/chats/new.tsx`, `src/app/(tabs)/chats/[roomId]/members.tsx`, `src/app/(tabs)/chats/[roomId]/invite.tsx`, `src/domain/chat/components/UserPicker.tsx`
- Modify: `RoomHeader.tsx` — 우측 `users` 아이콘(+ 활성 멤버 수) → members, `more` → 방 메뉴(알림 끄기/켜기, 나가기)

**Interfaces:**
- Consumes: DESK `useCreateRoom`/`useInviteMember`/`useKickMember`/`useToggleMute`/`useLeaveRoom`(Task 5 에서 이식된 rooms/members 쿼리), `useUserSearch`, 유틸 `newRoomTitle`, `roomTitleError`, `addPick`, `removePick`, `isAlreadyMember`, `canKick`, `activeMembers`
- 새 방: 제목(선택) + `UserPicker`(검색 → 선택 칩) → 생성 후 선택 사용자 초대 → 그 방으로 replace 이동. 제목 비우면 `newRoomTitle`(DESK 와 같은 자동 제목)
- 초대: `UserPicker`, 이미 멤버는 비활성
- 멤버 목록: `activeMembers`, 방장 표시, `canKick` 이면 행 길게 눌러 강퇴(확인 Alert)
- 나가기: 확인 Alert → `leaveRoom` → 목록으로, 고정 목록에서도 제거

- [ ] **Step 1:** 구현
- [ ] **Step 2:** 시뮬레이터: 1:1 방 생성 시 상대 이름이 방 제목으로 보임(`roomDisplayTitle`), 초대가 데스크톱에 실시간 반영, 강퇴·나가기·알림 끄기
- [ ] **Step 3:** 게이트, Commit `feat: 방 만들기·초대·멤버 관리`

### Task 12: 설정 화면

**Files:**
- Create: `src/app/(tabs)/settings/_layout.tsx`, `src/app/(tabs)/settings/index.tsx`, `src/domain/users/queries/userDetail.tsx`, `src/domain/settings/components/{ProfileCard,ThemeOptions,LanguageOptions}.tsx`
- Modify: locales `settings.*`

**Interfaces:**
- `useUserDetail(id?: string): { user?: UserDetail; isLoading: boolean }` — 키 `['users', id, 'detail']`, `getUserDetail(id, { accessToken })`, `enabled: !!id`, id = `userinfo.sub`
- 화면(설정 A안 + 프로필 B안, 목업 참조), 섹션 제목은 `SectionHead`:
  - `ProfileCard`: 1행 `UserAvatar`(52) + `username`(semibold) 같은 줄에 `position.name`(secondary) / 아래 `userId`(muted). 2행 `users` 아이콘 + 그룹 칩(`groups[].group.name`, `isLeader` 면 `bg-accent text-on-accent` + `· 리더`/`· Lead`), 줄바꿈. 3행 카드 폭 로그아웃 버튼(`border-error text-error-text` + `logout` 아이콘) → `onLogout`. 직급 없으면 생략, 그룹 없으면 2행 생략. 로딩 중엔 userinfo 의 이름으로 먼저 표시
  - `/ 테마`: ontime `src/app/(tabs)/profile/index.tsx` 의 `THEME_OPTIONS`·`ThemePreview`·선택 카드 이식(`ThemeContext`)
  - `/ 언어`: 같은 카드 모양 3칸 — `system`("Auto"), `ko`("가"), `en`("Aa"), 라벨 `settings.languageSystem`/`한국어`/`English`, `I18nContext.onUpdateLanguage`
  - 버전 카드: `Constants.expoConfig?.version`
  - radio 접근성(`accessibilityRole="radiogroup"`/`"radio"`, `accessibilityState.selected`)

- [ ] **Step 1:** 구현
- [ ] **Step 2:** 시뮬레이터: 테마 3종 즉시 반영, 언어 시스템/ko/en 즉시 반영·재시작 후 유지, 그룹 여러 개·리더 칩·직급 없음 케이스(API 응답 확인)
- [ ] **Step 3:** 게이트, Commit `feat: 설정 화면 (프로필·테마·언어)`

### Task 13: 마무리 점검

**Files:** 필요 시 수정만

- [ ] **Step 1:** 템플릿 잔여 문구·라우트 정리 확인: `grep -rn "template-expo-app\|templateexpoapp\|tabs.home\|tabs.schedule" src app.config.ts` → 결과 없음(문서 제외)
- [ ] **Step 2:** `yarn test && yarn lint && yarn prettier` 통과
- [ ] **Step 3:** Review Focus 1~5 를 시뮬레이터에서 순서대로 수동 확인(백그라운드 복귀 수신, 토큰 만료는 SecureStore 의 만료 시각을 과거로 바꿔 확인, 데스크톱 이상 메타데이터, 고정 방에서 강퇴, 첨부 일부 실패는 비행기 모드로 재현)
- [ ] **Step 4:** light/dark × ko/en 으로 전 화면 확인 후 Commit (변경 있으면) `fix: 마무리 점검 반영`
- [ ] **Step 5:** AGENTS.md "Before finishing a branch" 절차(브랜치 변경 UI 파일 대상 `better-interface`)는 전체 코드 리뷰 뒤 실행

### Task 14: 앱 표시 이름 · 앱 아이콘 · 스플래시 (사용자 추가 요청 2026-12-12)

목업: `docs/superpowers/specs/2026-12-12-keyflow-talk-mobile-chat/icon-splash-mockup.html` — 아이콘 **A**, 스플래시 **B**.

**Files:**
- Modify: `app.config.ts` — `name: 'KeyFlow Talk'` (slug·scheme·bundle·package 는 그대로), `icon`, `ios.icon`(Icon Composer `assets/expo.icon` 대신 PNG), `android.adaptiveIcon`, `expo-splash-screen` plugin
- Modify: `src/shared/i18n/locales/{ko,en}.json` — `login.title` = `KeyFlow Talk`, `app.name` = `KeyFlow Talk`
- Create/replace: `assets/images/icon.png`(1024, 투명 없음), `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png`, `favicon.png`; Delete: `assets/expo.icon/`, `assets/lotties/splash-lottie.json`(다른 사용처 없게 정리 — `login.tsx` 의 로티는 Task 14 에서 K 로고로 교체)
- Create: `src/shared/components/logo/KeyflowLogo.tsx`; Modify: `src/shared/loaders/app/AnimateAppLoader.tsx`, `src/app/login.tsx`

**Interfaces / 값:**
- K 마크 기하(1024 viewBox, DESK `src-tauri/icons/tray.svg`): 막대 `rect x=230 y=200 w=150 h=624 rx=75`; 꺾쇠 위 `M420 512 L720 230 c36-32 94-7 94 41 c0 15-6 30-18 40 L580 512 Z`; 꺾쇠 아래 `M420 512 L580 512 L796 713 c12 10 18 25 18 40 c0 48-58 73-94 41 Z`
- 아이콘(A, DESK `src-tauri/icons/icon.png` 와 같은 모습): 배경 `#161616` 꽉 채움, 막대 `#ffffff`, 꺾쇠 위 `#d4d4d4`, 아래 `#9e9e9e`, 마크는 가운데 약 62% 크기. Android adaptive: background 단색 `#161616`, foreground 는 마크를 안전 영역(가운데 66%) 안에, monochrome 은 흰 마크
- PNG 생성은 일회성 도구로(예: `npx @resvg/resvg-js-cli`) — 프로젝트 의존성 추가 금지. 생성에 쓴 SVG 원본은 `assets/images/source/` 에 함께 커밋
- `KeyflowLogo({ size, animated, onAnimationEnd })` — react-native-svg + reanimated. 색: light 막대 `#161616`·위 `#6a6a6a`·아래 `#9e9e9e`, dark 막대 `#ffffff`·위 `#d4d4d4`·아래 `#9e9e9e`. `animated` 면 막대 scaleY 0→1(500ms, ease-out), 꺾쇠 translateX -60→0 + opacity 0→1(900ms, 300ms 지연), 끝나면 `onAnimationEnd`
- **Ruling:** 네이티브 스플래시는 body 색(`#f1f1f1` / dark `#1b1b1b`) 배경만(iOS 는 이미지 없음 수준으로 작게/투명) — 이어지는 로더가 로고를 그려 넣기 때문에 완성된 로고가 먼저 보였다 사라지는 깜빡임을 막는다. Android 12+ 는 시스템이 아이콘을 잠깐 보여주므로 그대로 둔다
- `AnimateAppLoader`: 네이티브 스플래시를 숨긴 즉시(지금의 1초 빈 화면 대기 제거) body 배경에 `KeyflowLogo size=84 animated` + 아래 `t('app.name')`(semibold 17, 로고 끝날 때 fade-in 200ms), 애니메이션 끝 + 200ms 후 오버레이 fade-out 300ms 로 앱 표시. reduce motion 이면 애니메이션 없이 400ms 후 전환
- `login.tsx`: 로티 대신 `KeyflowLogo size=96`(정적) + `t('login.title')`

- [ ] **Step 1:** SVG 원본 작성 → PNG 생성 → 이미지 파일 직접 열어 확인(검정 배경 꽉 참, 마크 가운데)
- [ ] **Step 2:** config·로고 컴포넌트·로더·로그인 수정
- [ ] **Step 3:** `npx expo prebuild --clean --platform ios` + `yarn ios`: 홈 화면 아이콘, 앱 이름 "KeyFlow Talk", 실행 시 스플래시 애니메이션 light/dark, 로그인 화면 로고 확인 (시뮬레이터 스크린샷을 리포트에 첨부 경로로)
- [ ] **Step 4:** `yarn test && yarn lint && yarn prettier`, Commit `feat: 앱 이름·아이콘·스플래시를 KeyFlow Talk 브랜드로 변경`

### Task 15: NativeWind / react-native-css 업그레이드로 아이콘 폰트 로딩 수정 (사용자 결정 2026-12-12, Task 11 직후 실행)

원인: `react-native-css@3.1.0-rc.0` 의 `react-native` re-export 에 RN 0.88 의 `AssetRegistry` 가 없어 expo-asset → expo-font 로딩이 `getAssetByID of undefined` 로 실패(Ionicons/MaterialIcons 미표시).

**Files:** `package.json`, `yarn.lock`, 필요 시 `metro.config.js`, `babel.config.js`, `postcss.config.*`, `src/app/global.css`, 깨진 스타일이 있는 컴포넌트

- [ ] **Step 1:** ctx7 로 NativeWind v5 / react-native-css v4 마이그레이션 문서 확인(`npx ctx7@latest library "NativeWind" "v5 rc2 react-native-css 4 migration"`)
- [ ] **Step 2:** `yarn add nativewind@5.0.0-rc.2 react-native-css@4.0.0-rc.1` 후 문서대로 설정 변경
- [ ] **Step 3:** `yarn ios`(prebuild --clean 금지, 로그인 유지): 실행 시 `getAssetByID` 레드박스가 없고 탭 바 Ionicons·로그인 아이콘이 보이는지 확인
- [ ] **Step 4:** 기존 화면 회귀 확인 — 방 목록, 대화방(말풍선·구분선·입력창), 첨부, 방 관리, 설정의 light/dark 스크린샷을 이전 태스크 스크린샷과 비교. 깨진 클래스만 수정
- [ ] **Step 5:** `yarn test && yarn lint && yarn prettier`, Commit `build: nativewind rc.2 / react-native-css 4 로 올려 아이콘 폰트 로딩 수정`
