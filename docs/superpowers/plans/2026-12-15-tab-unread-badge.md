# Chats Tab Unread Badge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Red total-unread badge on the chats tab of the floating tab bar.

**Architecture:** `useIconBadge()` returns the count it already queries; `TabLayout` passes `tabBadgeCount(count)` to `JsTabs` as `chatsBadge`, which sets the chats screen's `tabBarBadge`; `FloatingTabBar` draws `options.tabBarBadge`.

**Tech Stack:** Expo Router JS tabs, NativeWind, React Query.

**Spec:** `docs/superpowers/specs/2026-12-15-tab-unread-badge-design.md`

## Global Constraints

- Colors from the `error` token: `bg-error dark:bg-error-dark`, `text-on-error dark:text-on-error-dark`.
- Badge text `allowFontScaling={false}`, like the tab label.
- Reuse i18n `chat.unread` ("안 읽은 메시지 {{n}}개" / "{{n}} unread") — no new key.

## Review Focus

- `300+` must fit without clipping inside the 112px item and not be cut by the glass bar.
- Dark mode: text on `#ff705d` is `#111111`.
- Count 0 / not loaded: no badge, label is just "채팅".

---

### Task 1: `tabBadgeCount`

**Files:** Modify `src/utils/push.ts`, `src/utils/push.test.ts`

**Interfaces:** Produces `tabBadgeCount(count: number | undefined): string | null`.

- [ ] Test: `null` for `0`, `-1`, `undefined`, `NaN`; `'12'` for 12; `'300'` for 300; `'300+'` for 301.
- [ ] Run `yarn test` → FAIL; implement; run → PASS; commit `feat: 탭 배지 숫자 helper 추가`.

### Task 2: Draw the badge

**Files:** Modify `src/domain/chat/queries/members.tsx` (`useIconBadge` returns `number | undefined`), `src/app/(tabs)/_layout.tsx`, `src/shared/components/tabs/JsTabs.tsx` (prop `chatsBadge?: string | null` → chats `tabBarBadge: chatsBadge ?? undefined`), `src/shared/components/tabs/FloatingTabBar.tsx`.

**Interfaces:** Consumes `tabBadgeCount` (Task 1).

- [ ] In `FloatingTabBar`, wrap the icon in a relative `View`; when `options.tabBarBadge` is set, absolute pill at top −6 / left 14 from the icon, height 18, minWidth 18, px 5, rounded-full, ring 2px in the bar background (`#ffffff` light / `#262626` dark), text `text-[11px] font-bold`. `accessibilityLabel` = `title` + `, ` + `t('chat.unread', { n: badge })`.
- [ ] Verify `yarn test && yarn lint`, `npx tsc --noEmit`; simulator screenshot light/dark with a badge.
- [ ] Commit `feat: 채팅 탭에 전체 안 읽은 수 배지 표시`.
