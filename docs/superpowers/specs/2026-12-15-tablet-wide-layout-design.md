# Tablet Wide Layout — Design

Branch: `feature/push-message` (after push + tab badge work).

## Intent

KeyFlow Talk is used on a company desk with an iPad standing in **landscape**. On a wide screen the app should
look and work like the desktop app (`/Users/hwpark/Documents/rust-workspace/keyflow-talk-app`, `ChatShell.tsx`):
room list on the left, the open conversation on the right — not one phone screen stretched across the tablet.

## Goals

- Wide layout (mockup **A**, user's pick): sidebar on the body background (`bg-body`), right side a rounded
  `bg-surface` card with an 8pt gap on top/right/bottom, as desktop `ChatShell` (`py-2 pr-2`, `rounded-2xl`).
- Sidebar: room search + room list (pinned / chats sections, unread badges, swipe/long-press actions as today),
  new-room button, and **my profile row at the bottom**. Profile row → menu with **설정** and **로그아웃**.
- Right card:
  - no room selected → empty state (desktop: mascot-free text "대화방을 선택하세요"-style message, existing i18n if any).
  - room selected → room header + conversation + composer (today's room screen).
  - members button in the room header toggles a **member panel inside the card, right of the conversation**
    (desktop `MemberPanel`), instead of pushing the members screen.
  - 설정 → today's settings screen content in the right card.
- Floating tab bar hidden in the wide layout.
- Tablets (iPad **and Android tablets**) may rotate (landscape and portrait); phones stay portrait-only.
- Narrow width (iPhone, 11" / mini iPad portrait, Split View / Slide Over) falls back to today's phone layout, live, on
  resize. The rule is **width only**: a 13" iPad in portrait (1024pt) gets the wide layout. _(My call: the user's
  goal is "wide screen looks like desktop"; 1024pt fits sidebar + conversation.)_
- Push tap, toast tap, deep links (`/chats/{id}`) keep working in both layouts.

## Non-goals

- Resizable sidebar (desktop drag handle) — fixed width.
- Desktop-only features: project tab, command palette (⌘K), title bar controls, update banner.
- Hardware keyboard shortcuts beyond what RN gives for free.
- New screens. Invite, new room, image viewer keep their current presentation (pushed / modal) inside the right card
  area or full screen as they do today.

## Anti-goals

- Two copies of the chat screens (one per layout) drifting apart.
- Navigation that breaks push/toast `openRoom` or back behavior.
- A wide layout on iPhone landscape or any width where the conversation becomes cramped.

## Constraints

- Expo SDK 58, expo-router ~58 (JS tabs + stacks), NativeWind, Astryx tokens (`docs/design/astryx-design.md`).
- Light/dark and ko/en must both work; quality gates in `docs/agents/workflows/dev-env.md`.
- Orientation is native config: `app.config.ts` `orientation: 'portrait'` today. Changing it needs a rebuild
  (`npx expo run:ios`).
- `src/` placement rules in `docs/agents/structure.md`; section comments in `docs/agents/conventions/react-sections.md`.

## Approaches

- **A (chosen) — sidebar above the tabs, routes unchanged.** When wide, `src/app/(tabs)/_layout.tsx` renders
  `[Sidebar | card(JsTabs with tab bar hidden)]`. Room press → `/chats/{id}`, 설정 → `/settings`. Right card shows
  whatever route is active. Push/toast/back keep working; the phone layout is the same tree minus the sidebar.
- B — wide-only shell driven by `selectedRoomId` (desktop style, no routes). Rejected: push/toast navigate by route,
  so B needs a second navigation path, and two screen trees.
- C — permanent drawer navigator. Rejected: new dependency and a navigator restructure for no gain over A.

## Design (decided)

1. **Wide detection:** `useWideLayout(): boolean` = `useWindowDimensions().width >= 840` (sidebar 320 + desktop's
   `CHAT_MIN` 480 + margins). Live on rotation/resize. _Was 900; lowered to 840 (see Decisions log)._
2. **Orientation:** `orientation: 'default'`.
   - iOS: `ios.infoPlist.UISupportedInterfaceOrientations` = portrait only; `UISupportedInterfaceOrientations~ipad` =
     all four (native, no flash of landscape on iPhone).
   - Android: add `expo-screen-orientation` (`npx expo install`); at startup, if
     `Device.deviceType !== Device.DeviceType.TABLET`, `ScreenOrientation.lockAsync(OrientationLock.PORTRAIT_UP)`.
     Android tablets stay unlocked. (User decision 2026-12-15: support Android tablets.)
3. **Shell (`(tabs)/_layout.tsx`):** wide → row: `Sidebar` (width 320, `bg-body`) + card
   (`flex-1 m-2 ml-0 rounded-container overflow-hidden bg-surface`) containing `JsTabs`; `FloatingTabBar` returns
   `null` when wide (and `useTabBarSpace` returns 0 so screens don't pad for it).
4. **Sidebar content:** extract today's list part of `src/app/(tabs)/chats/index.tsx` (search, sections, FlashList,
   new-room button, room action sheet) into a component used by both the chats index (narrow) and the sidebar
   (wide). Selected room row is highlighted (`selectedRoomId`). Room press in wide uses `openRoom`
   (`src/domain/chat/navigation.ts`) so the right card replaces the open room instead of stacking rooms.
5. **Chats index when wide:** renders the empty state only (list lives in the sidebar).
6. **Profile row + menu:** avatar + name + userId (reuse `UserAvatar`, `useUserDetail`), opens a menu
   (existing `BottomSheet`) with 설정 (→ `/settings` tab) and 로그아웃 (same confirm as `ProfileCard`).
7. **Member panel:** extract the members list of `[roomId]/members.tsx` into a component; in wide, the room
   header's members button toggles it as a 300pt-wide column inside the room screen (border-left divider);
   invite still navigates to `/chats/[roomId]/invite`. Narrow keeps pushing the members route.
8. **Safe areas:** in wide, the card handles insets (top/bottom/right); screens inside must not double-pad top
   inset. _Builder verifies on iPad simulator._

## Left to the builder

- Component names/locations per `docs/agents/structure.md`.
- Empty-state copy (reuse existing key if present, else add ko/en).
- Whether settings' page title stays inside the card in wide.
- Exact card radius token (`rounded-container` 16pt) and divider tokens.

9. **Settings while a room is open (my call):** the room stays "open" behind settings, as on phones and as desktop
   (settings is a separate window there): its sidebar row stays highlighted, its realtime topics stay subscribed, its
   toasts stay suppressed. Mark-read already stops (`useMarkRead` needs the room screen focused). Going back to chats
   (sidebar room press) shows it again. Clearing `selectedRoomId` on blur was rejected: members/invite/viewer screens
   pushed over the room would lose its live updates.
10. **Room header back button:** hidden in the wide layout (user decision 2026-12-15, option 1 of 3: hide / ✕ close /
    keep ‹). Rooms change from the sidebar, as on desktop. Narrow keeps the back button.

## Decisions log

- 2026-12-15: breakpoint lowered from 900 to 840 so unfolded foldables (~880dp) get the wide layout; 11" iPad portrait (834) stays narrow.

- 2026-12-15: Android tablets included; `expo-screen-orientation` added for the phone lock.
- 2026-12-15: wide layout hides the room header back button.
