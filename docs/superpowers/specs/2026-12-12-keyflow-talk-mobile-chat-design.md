# keyflow-talk 모바일 채팅 앱 — 설계

- 날짜: 2026-12-12
- 브랜치: `feature/chat-function` (이 브랜치에서 작업)
- 목업: [`chat-mockup.html`](2026-12-12-keyflow-talk-mobile-chat/chat-mockup.html) (채팅 A안 v4), [`settings-mockup.html`](2026-12-12-keyflow-talk-mobile-chat/settings-mockup.html) (설정 — **A안** 채택)

## 1. 의도와 이유

keyflow-talk 은 지금 데스크톱(Tauri) 앱만 있다. 사용자들이 모바일 앱을 요청했다. 주 사용자는 **데스크톱 앱을 이미 쓰는 같은 사람들**이고, 이동 중에 같은 대화방을 이어서 쓴다. 그래서 기준은 "데스크톱에서 하던 대화가 모바일에서 끊기지 않는 것"이며, 생김새와 데이터 형식도 데스크톱과 맞춘다.

## 2. 목표 / 비목표 / 실패 조건

**목표**
- KeyFlow OAuth 2.0 로그인 (authorization code + PKCE)
- 채팅 (§5 범위)
- 설정: 테마(시스템/라이트/다크), 언어(시스템/한국어/English), 로그아웃, 버전

**비목표 (이번에 안 함)**
- 모바일 푸시 — 나중에. 템플릿의 `src/domain/notifications/` 와 `AuthProvider` 의 푸시 provider 삭제 코드는 **그대로 둔다**.
- 폴더 zip 업로드, 드래그&드롭, 첨부 전용 창(검색/필터/기간), 커맨드 팔레트
- 링크 미리보기, 프로젝트 연결(`metadata.project`), 프로젝트/업데이터 등 채팅 외 기능
- 고정 방의 기기 간 동기화

**실패 조건 (동작해도 실패로 본다)**
- 데스크톱 클라이언트가 쓴 메시지 메타데이터(답장 등)를 모바일이 깨뜨리거나, 모바일이 쓴 것을 데스크톱이 못 읽음
- 앱을 백그라운드에서 돌아왔을 때 놓친 메시지가 안 보이거나 연결이 죽은 채로 남음
- 라이트/다크, ko/en 중 하나라도 깨진 화면

## 3. 제약

- 스택은 기존 템플릿 그대로: Expo SDK 58, expo-router, NativeWind 5, React Query, zustand, ky, i18next. 규칙은 `AGENTS.md` 와 `docs/agents/**` 를 따른다.
- 디자인 토큰은 Astryx (`docs/design/astryx-design.md`). 확장 토큰(info/success/warning/error 등)은 ontime 앱 `src/app/global.css` 의 것을 가져온다.
- 호스트
  - OAuth: `https://auth.keyflow-dev.com` (`/oauth2/authorize`, `/oauth2/token`, `/oauth2/revoke`, `/userinfo`, `/connect/logout`)
  - REST: `https://auth.keyflow-dev.com/api` — `chat-apis.json` 의 서버 항목은 localhost 뿐이지만 데스크톱 앱이 실제로 이 주소를 쓴다 (`src-tauri/src/shared/http.rs:9`).
  - 실시간: `wss://auth.keyflow-dev.com/api/v1/ws`
- API 문서: `~/Downloads/authorization-server-apis.json`, `~/Downloads/chat-apis.json`
- 데스크톱 참고 소스: `/Users/hwpark/Documents/rust-workspace/keyflow-talk-app` (채팅 부분만)
- secret 파일(`.env`, `google-services.json` 등)은 커밋하지 않는다.

## 4. 접근 방식 (검토한 것과 선택)

**실시간 연결**
| | 내용 | 결과 |
|---|---|---|
| A. `@stomp/stompjs` | heartbeat·재연결·구독 관리를 라이브러리가 처리. 의존성 1개 추가 | **채택** — 모바일은 앱 전환·네트워크 변경으로 연결이 자주 끊기는데 이 부분을 손으로 짜면 버그가 가장 많이 난다 |
| B. 직접 구현 (데스크톱 `stomp.rs` 처럼) | 의존성 없음, 프레임/재연결/ping 을 직접 작성 | 기각 |

**화면 디자인** (Visual Companion 으로 3안씩 비교)
- 채팅: A 메신저형 / B 카드형 / C Slack형 중 **A**, 이후 데스크톱 스타일을 입혀 **v4** 로 확정
- 설정: A ontime 확장형 / B 테마카드+언어 세그먼트 / C 리스트+시트 중 **A**

## 5. 결정된 것

### 5.1 기능 범위

- **방 목록**: `GET /v1/chat/rooms/me`. 방 이름, 마지막 메시지 미리보기, 상대 시간, 안 읽은 수 배지, 음소거 아이콘. 상단 검색(방 이름, 서버 검색 — §5.9).
  - **고정(pin)**: 방을 길게 눌러 메뉴에서 고정/해제. **기기 로컬에만 저장**(zustand persist + AsyncStorage). 목록은 `/ 고정됨 ───` 섹션과 `/ 대화방 ───` 섹션으로 나뉜다(고정된 방이 없으면 고정됨 섹션은 숨김).
- **대화방**
  - 이전 메시지 커서 페이지네이션 (`cursorMessageId`, `size`)
  - 실시간 수신 (STOMP)
  - 날짜 구분선 `/ 2026-12-11 (금) ───` (en: `(Fri)`), 스크롤 시 상단에 붙음
  - 보내기 (TEXT), 수정, 삭제(soft), 답장(인용)
  - 읽음 처리 (`POST .../members/{id}/read`), 입력 중 전송 (`POST .../members/{id}/typing`)
  - 첨부 보내기: 사진 보관함 / 카메라 / 파일 선택
  - 첨부 보기: 이미지는 전체 화면 보기, 파일은 다운로드 후 공유 시트
  - 전송 실패 시 "전송 실패 · 다시 시도"
- **방 관리**: 새 방 만들기, 멤버 초대(사용자 검색은 `GET /v1/users/summaries`, scope `users:read:summary`), 멤버 목록, 나가기, 알림 끄기(`muted`)
- **설정**: 프로필(아바타·이름·아이디·로그아웃), 테마, 언어, 버전

### 5.2 데스크톱과 데이터 호환 (중요)

같은 방에서 데스크톱과 모바일이 섞여 쓰이므로 아래는 **데스크톱 구현을 그대로 따른다**.
- 답장: `metadata.replyTo` — 형식과 파싱 규칙은 데스크톱 `src/utils/reply.ts` (`replyToOf`, 파싱 시 모양이 다르면 `null`).
- 낙관적 전송: `metadata.clientId` 로 전송 중 → 서버 응답 메시지를 매칭 (`MessageGroup.tsx` `messageKey`).
- 안 읽은 사람 수: 데스크톱 `src/utils/members.ts` `unreadCount` 와 같은 규칙 (나간 멤버·보낸 사람 제외, `joinAt` 이후 멤버만, `lastReadMessageId` 비교).
- 수정됨 판정, 삭제된 메시지 표시, 메시지 묶음 규칙(`src/utils/groupMessages.ts`), 날짜 라벨(`src/utils/dayDivider.ts`), 상대 시간 표기도 데스크톱 유틸을 옮긴다.
- 첨부 업로드 흐름 (`src-tauri/src/domain/chat/upload.rs`): `FILE` 메시지 전송 → 파일마다 `POST .../messages/{id}/attachments` (uploadUrl 발급) → presigned URL 에 **토큰 없이** `PUT` → `POST .../attachments/{aid}/complete`. 실패한 파일은 그 첨부를 삭제.

### 5.3 실시간 (STOMP)

데스크톱 `realtime.rs` 의 동작을 `@stomp/stompjs` 로 옮긴다.
- 연결: `wss://auth.keyflow-dev.com/api/v1/ws` (SockJS 아님). 토큰은 핸드셰이크가 아니라 **CONNECT 프레임 헤더** `Authorization: Bearer <accessToken>`.
- 구독
  - `/users/{sub}/queue` — 방 JSON. `lastMessage` 있으면 새 메시지 알림, 없으면 초대 → 방 목록 갱신
  - `/topic/rooms/{roomId}` — 메시지 (새 메시지/수정/삭제)
  - `/topic/rooms/{roomId}/members` — 멤버 (읽음 `lastReadMessageId`, 입력 중 `typing`, 음소거)
  - 내 방 목록이 바뀌면 구독도 맞춰 추가/해제
- 수신 반영: 메시지는 React Query 캐시에 `setQueryData` 로 직접 넣고, 방 목록은 invalidate.
- 생명주기: 앱이 백그라운드로 가면 연결을 끊고, 포그라운드로 오면 재연결 + 열린 방의 최신 메시지와 방 목록을 다시 불러온다(푸시 붙이기 전까지의 동작).
- CONNECT 실패/ERROR 프레임이면 토큰 갱신 후 재시도 (데스크톱과 동일).

### 5.4 인증

- 템플릿의 `AuthProvider` / `login.tsx` (expo-auth-session, PKCE, SecureStore, 자동 갱신)를 그대로 쓴다.
- 바꿀 것: scope 에 `users:read:summary` 추가, host/client 정보는 기존 `.env` 키(`AUTHORIZATION_HOST`, `AUTHORIZATION_CLIENT_ID`, `AUTHORIZATION_CLIENT_SECRET`, `EXPO_PUBLIC_API_HOST`) 로 주입.
- 공유 `ky` 인스턴스(`src/shared/api/index.ts`)에 bearer 토큰을 붙이고, 401 이면 토큰 갱신 후 1회 재시도 (데스크톱 `authed()` 와 동일).

### 5.5 화면과 내비게이션

- 탭: **기존 `JsTabs` + `FloatingTabBar` 유지**. 탭은 `채팅` / `설정` 두 개로 줄인다. 아이콘은 Ionicons (`chatbubbles` / `settings`, focused 시 채움, 아니면 `-outline`).
- 템플릿 탭 화면 `(home)`, `schedule`, `notification`, `profile` 은 채팅/설정으로 대체한다.
- 대화방, 새 방, 초대, 멤버 목록, 이미지 보기는 탭 위 stack 화면(탭 바 안 보임).
- 떠 있는 탭 바에 가려지지 않게 방 목록·설정은 하단 여백을 둔다.

### 5.6 비주얼 (목업 기준)

- **섹션 제목**: 데스크톱 `section-head` — 회색 `/`(light `#919191`, dark `#525252`) · semibold 라벨 · 오른쪽 끝까지 1px 선(divider 색). 방 목록 섹션, 대화방 날짜 구분선, 설정 섹션(`/ 테마`, `/ 언어`)에 쓴다. 공용 컴포넌트로 만든다.
- **말풍선**: 반경 20px, 꼬리 모서리만 4px (상대: 묶음 첫 말풍선 왼쪽 위, 나: 묶음 마지막 말풍선 오른쪽 아래). 대화 배경 surface(흰색/`#262626`), 상대 말풍선 neutral 6%(dark 10%), 내 말풍선 accent(`#1b1b1b`/`#f1f1f1`) + on-accent 글자.
- 연속 메시지는 아바타·이름 한 번, 시간은 묶음 마지막에만. 안 읽은 수는 말풍선 옆 시간 위 굵게.
- "여기까지 읽었습니다" 구분선, `(수정됨)`, 삭제된 메시지(이탤릭·muted), 입력 중 점 3개 말풍선, 답장 인용(왼쪽 2px 선 + 이름 + 미리보기).
- 데스크톱의 마우스 오버 툴바는 **길게 누르기 메뉴**(답장/복사/수정/삭제, 첨부면 다운로드)로 대체.
- **아이콘**: 데스크톱 `src/shared/components/icons/Icon.tsx` 의 SVG path 세트를 `react-native-svg` 로 옮긴 `Icon` 컴포넌트 (stroke 1.8, round cap/join). 탭 아이콘만 Ionicons.
- **입력창**: 데스크톱 Composer — 테두리 + 약한 그림자의 둥근 카드(반경 24px 내외). 위에 여러 줄 입력, 아래 줄 왼쪽 첨부(paperclip, ghost), 오른쪽 원형 accent 전송 버튼(send 아이콘). 모바일 터치 영역 40pt 이상.
- **설정 (A안)**: 프로필 카드(B안 가로형, §5.8) → `/ 테마` ontime 미리보기 3칸 카드 → `/ 언어` 같은 모양 3칸 카드(Auto/가/Aa) → 버전 카드. 테마 미리보기·카드 구성은 ontime `src/app/(tabs)/profile/index.tsx` 를 옮긴다.

### 5.7 다국어

- 기존 `I18nProvider` (system/ko/en, AsyncStorage 저장)를 그대로 쓰고 설정 화면에서 선택 UI 만 붙인다.
- 모든 문구는 `src/shared/i18n/locales/{ko,en}.json`. 날짜 라벨 요일과 상대 시간도 i18n 으로.

### 5.8 설정의 사용자 정보

- 프로필 카드는 `GET /v1/users/{userUniqueId}` (사용자 PK = userinfo `sub`) 로 조회한다. 기존 `src/domain/users/apis/users.ts` `getUserDetail` 을 쓰고, `UserDetail` 타입에 응답 필드 `position`(`{ id, name, description }`) 과 `groups`(`[{ id, isLeader, description, group: { id, name, ... } }]`) 를 추가한다.
- 레이아웃은 **프로필 카드 B안(가로형)** — 목업 [`profile-card-mockup.html`](2026-12-12-keyflow-talk-mobile-chat/profile-card-mockup.html) 의 B.
  - 1행: 아바타(52) 왼쪽, 오른쪽에 `이름`(semibold) + 같은 줄에 직급(secondary), 그 아래 아이디(muted).
  - 2행: users 아이콘 + 그룹 칩들(줄바꿈 허용). `isLeader` 인 그룹 칩은 accent 로 채우고 `그룹명 · 리더`(en: `Lead`).
  - 3행: 카드 폭 전체 로그아웃 버튼(error 테두리 + logout 아이콘).
  - 직급(`position.name`)이 없으면 생략, 그룹이 없으면 2행 생략.
- 아바타는 `GET /v1/users/{id}/avatar` (ontime 의 `UserAvatar` 처럼 이미지 + 실패 시 이니셜). 채팅의 멤버 아바타도 같은 컴포넌트를 쓴다.

### 5.9 리뷰 후 정한 것 (작성자 판단 — 검토 바람)

- **API 주소 형식**: `.env` 의 `EXPO_PUBLIC_API_HOST` 는 `https://auth.keyflow-dev.com` (경로 없이) 이고, 기존 코드처럼 요청 경로에 `api/` 를 붙인다 (`api/v1/chat/rooms/me`). `.env` 는 바꾸지 않는다.
- **방 검색은 서버 검색**: `GET /v1/chat/rooms/me?title=` 로 검색어별 쿼리를 둔다 (데스크톱 `src/utils/rooms.ts` 와 동일). 클라이언트 필터로는 아직 안 불러온 페이지의 방이 안 나오기 때문. (§5.1 의 "클라이언트 측" 을 대체)
- **고정 방은 ID 로 조회**: 고정 목록(로컬 ID 배열)의 방은 `GET /v1/chat/rooms/{id}` 로 따로 불러와 `/ 고정됨` 섹션에 두고, `/ 대화방` 목록에서는 제외. 고정된 방이 뒤 페이지에 있어도 빠지지 않게 하기 위함. 조회가 404/403 이면(나간 방) 고정 목록에서 지운다.
- **테스트**: 데스크톱에서 옮기는 순수 유틸(`reply`, `unreadCount`, `groupMessages`, `dayDivider`, `relativeTime`)은 데스크톱 테스트 케이스를 그대로 옮겨 검증한다. 이를 위해 dev 의존성으로 `jest-expo` 를 추가하고 `yarn test` 를 품질 게이트에 더한다. 화면 테스트는 하지 않는다(시뮬레이터 확인).
- **앱 정체성 변경 (사용자 승인)**: 템플릿 이름을 바꾼다.
  - `app.config.ts`: `name`/`slug` = `keyflow-talk`, `scheme` = `com.malgn.keyflow-talk` (데스크톱과 동일), iOS `bundleIdentifier` = `com.malgn.keyflow-talk`, Android `package` = `com.malgn.keyflowtalk` (Android package 는 하이픈을 허용하지 않아 하이픈만 뺌), `package.json` `name` 도 맞춘다.
  - redirect URI 는 데스크톱과 같은 `com.malgn.keyflow-talk://oauth/callback` 으로 맞춘다 (이미 등록돼 있으면 재사용 가능). 이에 맞춰 expo-router 콜백 라우트를 `src/app/oauth/callback.tsx` 로 옮긴다. 로그아웃 후 주소는 기존처럼 `com.malgn.keyflow-talk://login`.
  - **인증 서버 client 등록은 사용자가 직접 한다**: redirect URI, post-logout redirect URI, `users:read:summary` scope. 이 작업 전에는 로그인이 실패하므로 구현 계획의 첫 단계에서 사용자에게 확인을 받는다.
  - 네이티브 ID 가 바뀌므로 `expo prebuild --clean` 후 dev client 재빌드가 필요하다. Firebase(`google-services.json`)는 package 가 바뀌어 맞지 않게 되지만 푸시가 비목표이므로 이번엔 다루지 않는다 — 빌드가 막히면 `googleServicesFile` 설정을 잠시 빼는 쪽으로 사용자에게 묻는다.
- **앱 표시 이름·아이콘·스플래시 (사용자 추가 결정)**: 표시 이름 `KeyFlow Talk` (slug/scheme/ID 는 위 그대로). 아이콘은 데스크톱 K 로고 그대로(검정 바탕), 스플래시는 K 로고 애니메이션 + 앱 이름. 목업 `icon-splash-mockup.html` (아이콘 A, 스플래시 B).
- **첨부**: VIDEO 첨부는 파일처럼 표시. `downloadUrl` 은 만료되므로 다운로드/보기 직전에 첨부 상세를 다시 조회해 새 URL 을 쓴다 (데스크톱과 동일).

## 6. 구현자 재량 (빌더에게 맡김)

- 파일/도메인 배치 (`src/domain/chat/**`, `src/domain/users/**` 등) — `docs/agents/structure.md` 규칙 내에서
- 메시지 리스트 구현(`@shopify/flash-list` 이미 설치됨, inverted 여부 등), 키보드 처리
- 낙관적 업데이트 세부, 쿼리 키 구조
- 길게 누르기 메뉴 구현 방식(액션 시트 / 커스텀 팝오버)
- 첨부 선택/공유에 필요한 Expo 모듈 선택과 추가 (예: image-picker, document-picker, sharing, file-system)
- 새 방/초대/멤버 목록/이미지 보기 화면의 세부 레이아웃 — §5.6 의 토큰·컴포넌트로 구성
