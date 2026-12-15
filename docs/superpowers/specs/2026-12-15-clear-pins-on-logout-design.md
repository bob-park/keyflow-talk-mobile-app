# 로그아웃 시 채팅방 고정 삭제 — 설계

## 의도

채팅방 고정(`pinnedRoomIds`)은 기기에 저장되고 로그아웃 후에도 남는다. 그래서 다른 계정으로 로그인하면 이전 계정이
고정해 둔 채팅방이 목록에 보인다. 로그아웃하면 고정을 모두 지워 이를 막는다.

## 목표 / 비목표

- 목표: 로그아웃(수동, 토큰 만료 자동 로그아웃 모두) 후 고정이 하나도 남지 않는다. 앱을 재시작해도 되살아나지 않는다.
- 비목표: 계정별 고정 보관. 같은 계정으로 다시 로그인해도 고정은 사라져 있다(사용자 결정).
- 비목표: 서버의 `getRoom` 권한 확인. 비멤버에게 방을 응답하는지는 이 변경과 별개다.
- 안티 목표: 로그아웃이 아닌 때(백그라운드 전환, 소켓 재연결, 토큰 갱신)에 고정이 지워지는 것.

## 접근

1. **`resetChat` 이 고정도 비운다 (선택).** 로그아웃 때 이미 도는 초기화 한 곳만 고친다. 비운 값은 persist 로
   AsyncStorage 에도 반영된다.
2. `loggedOut`(유저 슬라이스)에서 지우기 — 유저 도메인이 채팅 상태를 건드리고 초기화 지점이 둘로 갈려 제외.
3. 로그인 시 계정이 바뀌었을 때만 지우기 / 계정별 저장 — "모두 사라지게" 라는 결정과 달라 제외.

## 변경

- `src/domain/chat/store/slice.ts`: `chatSessionDefaults()` 에 `pinnedRoomIds: []` 를 넣고, 슬라이스 초기값의 별도
  `pinnedRoomIds: []` 는 지운다. 주석 "The pins are the device's and stay" 를 고친다.
- `src/domain/chat/store/chat.state.ts`: `ChatSession` 에 `'pinnedRoomIds'` 추가, `pinnedRoomIds` / `resetChat` 주석 수정.
- `src/domain/chat/store/slice.test.ts`: `chatSessionDefaults` 가 `pinnedRoomIds` 를 갖지 않는다는 단언과
  "pins survive sign-out" 테스트를 "로그아웃하면 고정이 비워진다" 로 뒤집는다.
- `rootStore.ts` 의 `partialize` 는 그대로 둔다(로그인 중에는 계속 저장해야 한다).
- "on this device" 라고 적은 다른 주석(`queries/pins.tsx`, `queries/rooms.tsx`)은 여전히 사실이라 그대로 둔다.

## 제약

- `resetChat` 은 `realtime.tsx` 의 소켓 effect 정리(= 로그아웃으로 인한 unmount)에서 불린다.
- (리뷰 후 수정) 앱 실행 직후 세션이 만료돼 자동 로그아웃되면 채팅 화면이 mount 된 적이 없어 위 정리가 돌지 않는다.
  그래서 `AuthProvider.logout()` 에서도 `loggedOut()` 직후 `resetChat()` 을 부른다. "호출 지점은 늘리지 않는다" 는 처음 제약은 이 목표와 충돌해 철회했다.
- UI, 문구, 토큰 변경 없음.

## 확인

- `slice.test.ts` (`node --test`) 통과, `yarn lint`, `yarn prettier`.
- 시뮬레이터: 방 고정 → 로그아웃 → 같은/다른 계정 로그인 → 고정 섹션 없음. 고정 후 백그라운드 전환·앱 재시작에는 고정 유지.
