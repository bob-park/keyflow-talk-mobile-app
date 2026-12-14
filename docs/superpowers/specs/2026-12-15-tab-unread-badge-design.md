# Chats Tab Unread Badge — Design (short)

Branch: `feature/push-message`. Follows `2026-12-14-push-message-design.md`.

- **Intent:** the chats tab shows my total unread count, like the app icon, while the tab bar is visible (chats list / settings first screens).
- **Goals:** red badge (mockup B) on the chats tab icon's top-right corner; hidden at 0; `300+` above 300; screen reader reads "채팅, 안 읽은 메시지 12개".
- **Non-goals:** excluding muted rooms (server total as-is); badges on other tabs.
- **Approaches:**
  - **Chosen** — `JsTabs.tsx` reads `['chat', 'unread', 'me']` and passes it as the chats tab's `tabBarBadge` option; `FloatingTabBar.tsx` only draws `options.tabBarBadge`. Same freshness as the icon badge.
  - Rejected — `FloatingTabBar` reads the chat query itself: ties a shared component to the chat domain.
  - Mockups A (accent) and C (inline next to label) — user picked B.
- **Look:** `error` token (`#c9303a` + `#ffffff` light, `#ff705d` + `#111111` dark — dark text, not the mockup's white, for contrast); bold small text, `allowFontScaling={false}`; ring in the bar background color.
- **Label:** `tabBadgeCount(count)` → `null` at ≤ 0, `'300+'` above 300, else the number (tested). New i18n key in `ko`/`en`.
- **Left to the builder:** exact pill size/offset (mockup: 18px tall, top −6, left +14 from icon), sharing the query with `useIconBadge`.
