# Push Message Handling & App Icon Badge — Design

Branch: `feature/push-message`

## Intent

- 앱 아이콘 배지가 실제 안 읽은 메시지 수를 따라가야 한다. 방에서 읽으면 숫자가 줄어야 한다.
- 앱이 foreground 일 때 새 메시지 알림은 websocket toast 하나로만 보여 준다(OS 배너/푸시 토스트 중복 제거).
- 푸시를 누르면 해당 채팅방이 열린다.
- 방을 열면 알림 센터에 쌓인 그 방의 푸시를 지운다.

## Goals / Non-goals

- Goals: 위 네 가지 + iOS 시뮬레이터 테스트 방법.
- Non-goals: 채팅 탭(in-app) 배지, `300+` 문자열 표시, 서버 푸시 payload 변경(서버는 이미 `data.redirect = /chats/{roomId}` 로 수정됨), Android 런처별 배지 차이 대응.
- Anti-goals: 같은 메시지 알림이 두 번 이상 뜨는 것. 읽었는데 아이콘 숫자가 그대로인 것.

## Approaches

- **A (선택)** — React Query 로 `/v1/chat/rooms/me/unread` 를 `['chat', 'unread', 'me']` 키로 받고, 값이 바뀌면 `setBadgeCountAsync(min(count, 300))`. 기존 `['chat', 'unread']` prefix 무효화(소켓 catch-up)에 그대로 포함된다.
- B — 방 목록 캐시의 방별 unread 합산. 목록이 페이지 단위라 안 받은 방이 빠지고 전용 API 가 이미 있어 기각.
- C — 서버가 푸시 payload 에 badge 를 실어 보냄. 읽어도 숫자가 줄지 않아 기각.

## Design

1. **Total unread query** (`src/domain/chat/apis/chat.ts`, `src/domain/chat/queries/…`)
   - `getMyUnread()` → `GET /v1/chat/rooms/me/unread` → `{ count: number }`.
   - query key `['chat', 'unread', 'me']`, `refetchOnWindowFocus: true` (RQProvider 의 focusManager 가 AppState active 를 focus 로 처리).
   - 로그인 영역에 한 번 마운트되는 hook 이 `count` 가 바뀔 때 `Notifications.setBadgeCountAsync(Math.min(count, 300))`.
2. **Refetch 시점**
   - 앱 active: `refetchOnWindowFocus`.
   - 읽음 처리 후: `useMarkRead` `onSettled` 에서 `['chat', 'unread', 'me']` invalidate.
   - websocket 새 메시지 수신: 같은 키 invalidate.
   - 소켓 재연결 catch-up: 기존 `CATCH_UP_KEYS` 의 `['chat', 'unread']` 가 이미 포함.
3. **Foreground 푸시 억제** (`NotificationProvider.tsx`)
   - `setNotificationHandler` 가 banner/list/sound/badge 모두 `false` 반환 (foreground 에서만 호출되는 핸들러).
   - `addNotificationReceivedListener` 의 toast 제거.
4. **푸시 탭 → 채팅방**
   - `addNotificationResponseReceivedListener` 와 cold start(`Notifications.useLastNotificationResponse` 또는 `getLastNotificationResponseAsync`)에서 `data.redirect` 가 `/chats/` 로 시작하는 string 이면 `router.push(redirect, { dangerouslySingular: true })`.
   - 로그인 전이면 이동하지 않는다(로그인 흐름이 우선).
5. **방 열면 해당 푸시 제거** (`src/app/(tabs)/chats/[roomId]/index.tsx` 또는 hook)
   - 방 화면 진입 시, 그리고 그 방이 열린 상태로 앱이 active 로 돌아올 때 `getPresentedNotificationsAsync()` 중 `data.redirect === /chats/{roomId}` 인 것을 `dismissNotificationAsync(id)`.
6. **시뮬레이터 테스트**
   - `scripts/push/` 아래 예시 `.apns` 파일(`Simulator Target Bundle: com.malgn.keyflow-talk`, `data.redirect`).
   - `xcrun simctl push booted com.malgn.keyflow-talk <file>.apns` 또는 시뮬레이터에 파일 드래그.
   - simctl payload 에서 `redirect` 가 `content.data` 로 들어오는 위치는 구현 중 실제로 확인한다.

## Left to the builder

- hook/파일 이름과 위치(구조 규칙 `docs/agents/structure.md` 준수).
- `redirect` 검증의 세부(예: `/chats/` prefix 외 허용 여부) — 기본은 `/chats/` 만 허용.
- 300 cap 함수에 대한 작은 테스트.
