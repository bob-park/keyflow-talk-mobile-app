# Tablet Wide Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On screens ≥ 900pt wide, show a desktop-like layout: sidebar (room list + profile row) on the left, the active route in a rounded card on the right, members as an in-room side panel; tablets rotate, phones stay portrait.

**Architecture:** `(tabs)/_layout.tsx` wraps `JsTabs` in a `WideShell` when wide; routes stay the same, so push/toast/back keep working. The chats list becomes a component shared by the narrow chats index and the sidebar. Inside the card, safe-area insets are zeroed via `SafeAreaInsetsContext.Provider` so screens don't double-pad.

**Tech Stack:** Expo SDK 58, expo-router ~58 (JS tabs/stack), NativeWind, react-native-safe-area-context, expo-screen-orientation (new), expo-device.

**Spec:** `docs/superpowers/specs/2026-12-15-tablet-wide-layout-design.md`

## Global Constraints

- Wide = `width >= 900` (window width, live). Width only; 13" iPad portrait (1024) is wide.
- Sidebar width 320; card `m-2 ml-0 rounded-container overflow-hidden bg-surface dark:bg-surface-dark`; sidebar on `bg-body dark:bg-body-dark`.
- Member panel width 300 with a left divider (`border-content/10 dark:border-content-dark/10`).
- Wide hides the floating tab bar and the room header back button. Narrow is unchanged.
- Phones portrait-only (iOS via `infoPlist`, Android via `expo-screen-orientation` runtime lock); tablets all orientations.
- Empty state copy (from desktop): ko `대화방을 골라 대화를 시작해 보세요.` / en `Pick a room to start chatting.` → key `chat.noRoomSelected`.
- Profile menu items reuse `tabs.settings` and `settings.logout` (+ `settings.logoutConfirmTitle` confirm as `ProfileCard`).
- Light/dark and ko/en checked on an iPad simulator; quality gates `yarn test`, `yarn lint`, `yarn prettier`.

## Review Focus

- Rotating an iPad with a room open (wide ↔ narrow): same room stays open, no crash, back button appears/disappears.
- Push or toast tap in wide: room opens in the card, sidebar highlight moves, no room stacked on another.
- Safe areas in wide landscape: nothing under the status bar / home indicator, no double top padding in room/settings.
- Member panel open, then switch room: panel state for the new room starts closed (no stale members).
- Logout from the profile menu in wide: lands on login, no orphan sheet.

---

### Task 1: Wide detection + orientation

**Files:**
- Create: `src/utils/layout.ts`, `src/utils/layout.test.ts`
- Create: `src/shared/hooks/useWideLayout.ts`
- Create: `src/shared/hooks/usePhonePortraitLock.ts`
- Modify: `app.config.ts` (`orientation`, `ios.infoPlist`), `package.json` (via `npx expo install expo-screen-orientation`)
- Modify: `src/app/_layout.tsx` (call the lock hook once in `RootStackLayout`)

**Interfaces:**
- Produces: `WIDE_MIN = 900`, `isWideWidth(width: number): boolean` (`src/utils/layout.ts`); `useWideLayout(): boolean`; `usePhonePortraitLock(): void`.

- [ ] Test `isWideWidth`: `899 → false`, `900 → true`, `1024 → true`, `744 → false`, `834 → false`.
- [ ] `yarn test` → FAIL; implement; → PASS.
- [ ] `useWideLayout` = `isWideWidth(useWindowDimensions().width)`.
- [ ] `npx expo install expo-screen-orientation`. `usePhonePortraitLock`: on mount, if `Platform.OS === 'android' && Device.deviceType !== Device.DeviceType.TABLET`, `ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)`; errors ignored.
- [ ] `app.config.ts`: `orientation: 'default'`; `ios.infoPlist.UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait']`, `'UISupportedInterfaceOrientations~ipad'`: all four.
- [ ] Verify `npx expo config --type introspect | grep -A6 UISupportedInterfaceOrientations` shows both keys; commit `feat: 태블릿 회전 허용과 넓은 화면 판별`.

### Task 2: Room list component + selected row

**Files:**
- Create: `src/domain/chat/components/RoomListPane.tsx`
- Modify: `src/app/(tabs)/chats/index.tsx` (renders `RoomListPane` narrow, `RoomEmptyPane` wide)
- Create: `src/domain/chat/components/RoomEmptyPane.tsx`
- Modify: `src/domain/chat/components/RoomItem.tsx` (`selected?: boolean` → `bg-content/5 dark:bg-content-dark/10` row + `accessibilityState.selected`)
- Modify: `src/shared/i18n/locales/{ko,en}.json` (`chat.noRoomSelected`)

**Interfaces:**
- Consumes: `useWideLayout` (Task 1), `openRoom(router, roomId, segments)` (`src/domain/chat/navigation.ts`).
- Produces: `RoomListPane(): JSX.Element` — today's chats index body moved verbatim (header with title + new-room button, search, sections, FlashList, sheets). When wide: room press → `openRoom`, rows get `selected={view.room.id === selectedRoomId}`, bottom padding `insets.bottom + 12` instead of `useTabBarSpace()`. `RoomEmptyPane(): JSX.Element` — centered muted `chat.noRoomSelected`.

- [ ] Move the body; narrow behavior identical (diff review: only moves + the wide branches).
- [ ] Verify `yarn lint`, `npx tsc --noEmit`; iPhone simulator chats list unchanged (screenshot); commit `refactor: 채팅 목록을 컴포넌트로 분리하고 고른 방 표시 추가`.

### Task 3: Wide shell, sidebar, profile menu

**Files:**
- Create: `src/domain/chat/components/WideShell.tsx`
- Create: `src/domain/settings/components/ProfileMenu.tsx`
- Modify: `src/app/(tabs)/_layout.tsx`
- Modify: `src/shared/components/tabs/FloatingTabBar.tsx` (return `null` when wide)
- Modify: `src/shared/components/tabs/useTabBarSpace.ts` (wide → `insets.bottom + GAP`)

**Interfaces:**
- Consumes: `RoomListPane` (Task 2), `useWideLayout`.
- Produces: `WideShell({ children }: { children: ReactNode })` — row: sidebar `View` width 320 (`RoomListPane` flex-1 + `ProfileMenu` at the bottom, padded by real insets top/bottom/left) + card (margins 8, real insets top/bottom/right added to the margins) wrapping `children` in `SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}`. `ProfileMenu()` — row `UserAvatar` 36 + name + userId (same sources as `ProfileCard`), press opens `BottomSheet` with 설정 (`router.navigate('/settings')`) and 로그아웃 (same `Alert` confirm as `ProfileCard`).
- `TabLayout`: `wide ? <WideShell><JsTabs …/></WideShell> : <JsTabs …/>`.

- [ ] Implement; verify iPad simulator landscape light/dark: sidebar + card, empty state, tab bar gone, settings opens in the card, logout returns to login; commit `feat: 넓은 화면에서 사이드바와 카드 레이아웃 표시`.

### Task 4: Room screen in wide — no back button, member panel

**Files:**
- Create: `src/domain/chat/components/MembersPanel.tsx`
- Modify: `src/app/(tabs)/chats/[roomId]/members.tsx` (uses `MembersPanel` for the list)
- Modify: `src/domain/chat/components/RoomHeader.tsx` (`onBack?: () => void`; no button when undefined)
- Modify: `src/app/(tabs)/chats/[roomId]/index.tsx`

**Interfaces:**
- Consumes: `useWideLayout`.
- Produces: `MembersPanel({ roomId }: { roomId: string })` — the members list body (kick, error/retry, invite button → `/chats/[roomId]/invite`) moved from `members.tsx`; `members.tsx` keeps its header + back and renders the panel.
- Room screen wide: `onBack` not passed; `onMembers` toggles local `membersOpen` (reset when `roomId` changes); when open, row `[conversation flex-1 | MembersPanel width 300, left divider]`. Narrow: unchanged (push route).

- [ ] Implement; verify iPad: toggle panel, kick confirm, invite opens, switch room closes panel; rotate to narrow with a room open → back button shows, same room; iPhone unchanged.
- [ ] Commit `feat: 넓은 화면에서 멤버 패널과 뒤로 가기 숨김`.

### Task 5: iPad verification pass

**Files:** none (fixes go back to the owning task's files).

- [ ] Rebuild: `npx expo run:ios --device "iPad Pro 13-inch (M5)"` (or the available iPad simulator).
- [ ] Check the Review Focus list on the iPad simulator, light/dark, ko/en; push tap with `scripts/push/room.apns` in wide.
- [ ] Record results; commit fixes if any `fix: …`.
