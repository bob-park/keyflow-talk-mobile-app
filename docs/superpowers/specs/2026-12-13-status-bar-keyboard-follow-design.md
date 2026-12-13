# 상단 바 테마 · 키보드 시 최신 메시지 보이기 — 설계

## 의도

1. 설정에서 테마를 바꾸면 상단 바(시계·배터리) 색도 따라 바뀌어야 한다. 지금은 기기가 다크인데 앱을 라이트로 두면 시계가 흰색으로 남아 보이지 않는다.
2. 채팅방에서 키보드가 올라오면 최신 메시지가 가려지지 않고 보여야 한다.

## 목표 / 비목표

- 목표: 라이트/다크/시스템 어느 설정에서도 상단 바가 배경과 대비된다.
- 목표: 맨 아래를 보던 중 키보드가 올라오면 최신 메시지가 보이게 맨 아래로 내린다.
- 비목표: 이전 메시지를 읽는 중이면 키보드가 올라와도 위치를 옮기지 않는다(기존 "맨 아래일 때만 따라간다" 규칙).
- 비목표: 사진 뷰어의 흰 상단 바(`style="light"`)는 그대로 둔다.
- 안티골: 읽던 위치를 잃게 만드는 강제 스크롤.

## 접근

### 키보드 (사용자 선택: 방법 1)

- **방법 1 (선택):** `MessageList` 의 `FlashList` 에 `onLayout` 을 달고, 목록 높이가 줄었을 때 직전에 맨 아래였으면 `scrollToEnd`. iOS(`KeyboardAvoidingView`)와 Android(adjustResize) 모두 목록 높이 변화로 오므로 한 곳에서 처리되고, 답장/수정 바처럼 키보드 아닌 이유로 줄어드는 경우도 함께 해결된다.
- 방법 2 (기각): 키보드 이벤트를 직접 구독. 플랫폼별 이벤트가 달라 분기가 필요하고 키보드 외의 높이 변화를 놓친다.

### 상단 바

- 가설: iOS `Info.plist` 의 `UIViewControllerBasedStatusBarAppearance = true` 때문에 RN `StatusBar`(expo-status-bar)의 barStyle 이 무시되고, react-native-screens 의 화면별 `statusBarStyle` 이 상단 바를 정한다.
- 방법 (가설 확인 시): 루트 Stack 의 `screenOptions.statusBarStyle` 을 해석된 테마(`useColorScheme`)로 지정 — 라이트면 `dark`, 다크면 `light`. 사진 뷰어 화면은 `light` 유지.
- 기각: `Info.plist` 플래그를 끄는 것 — react-native-screens 의 화면별 상단 바 제어가 이 플래그를 전제로 한다.
- 먼저 시뮬레이터에서 재현해 가설을 확인한다. 다르면 사용자에게 다시 알린다.

## 제약

- 기존 `maintainVisibleContentPosition`, 새 메시지 따라가기, `atBottom` 판정 로직을 깨지 않는다.
- reduce motion 이면 스크롤 애니메이션을 끈다(기존 `handleTypingShown` 과 동일).
- Quality gates: `yarn lint`, `yarn prettier`, 시뮬레이터 light/dark 확인.

## 빌더에게 남긴 것

- "직전에 맨 아래였는지"를 읽는 방법(ref 등)과 높이 비교 방식.
- 상단 바 옵션을 어느 Stack 레벨(루트 / 탭 하위 Stack)에 둘지 — 실제로 상단 바를 쥔 화면에 맞춘다.
