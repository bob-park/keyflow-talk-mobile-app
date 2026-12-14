# Design System Based on Astryx

Source: <https://astryx.atmeta.com/docs/tokens> (neutral theme). Values are written as `light` / `dark`;
a single value is the same in both modes. Hue palette, data-visualization, and syntax tokens are not
copied here — read them at the source.

Astryx is a web system. Sizes below are given in px and map 1:1 to React Native density-independent
points; web-only rules (focus ring, breakpoints) are adapted for native in the sections that use them.

## 1. Visual Theme & Atmosphere

Astryx is a quiet, neutral system: a near-black accent on gray and white surfaces, with color reserved
for status. Screens sit on a light-gray body (`#f1f1f1`) and content lives on white surface cards
(`#ffffff`). Figtree handles every role — headings, body, labels — at semibold or lighter weights.

**Key Characteristics:**

- Neutral accent (`#1b1b1b` / `#f1f1f1`) — no brand color; CTAs are near-black, near-white in dark
- Gray body + white surface cards (`#f1f1f1` + `#ffffff` / `#1b1b1b` + `#262626`)
- Figtree for everything; headings are 600, never 700+ with negative tracking
- 12px radius controls, 16px radius containers
- Hairline translucent borders (`#00000014` / `#ffffff1A`)
- Color only for status: info blue, success green, warning yellow, error red

## 2. Color Palette & Roles

### Accent & Surfaces

| Token                        | Light       | Dark        | Role                           |
| ---------------------------- | ----------- | ----------- | ------------------------------ |
| `--color-accent`             | `#1b1b1b`   | `#f1f1f1`   | Primary CTA, active tab        |
| `--color-on-accent`          | `#ffffff`   | `#111111`   | Text on accent                 |
| `--color-accent-muted`       | `#d4d4d4`   | `#474747`   | Muted accent fill              |
| `--color-background-body`    | `#f1f1f1`   | `#1b1b1b`   | Screen background              |
| `--color-background-surface` | `#ffffff`   | `#262626`   | Cards, header, tab bar         |
| `--color-background-muted`   | `#f1f1f1`   | `#1b1b1b`   | Tracks, code background        |
| `--color-neutral`            | `#0000000F` | `#ffffff1A` | Neutral fill (ghost / pressed) |
| `--color-overlay`            | `#00000080` | `#000000CC` | Modal scrim                    |

### Text & Icon

| Token                    | Light     | Dark      |
| ------------------------ | --------- | --------- |
| `--color-text-primary`   | `#000000` | `#ffffff` |
| `--color-text-secondary` | `#474747` | `#9e9e9e` |
| `--color-text-disabled`  | `#919191` | `#525252` |
| `--color-text-accent`    | `#1b1b1b` | `#f1f1f1` |
| `--color-icon-secondary` | `#6a6a6a` | `#9e9e9e` |

### Border

| Token                       | Light       | Dark        | Role                      |
| --------------------------- | ----------- | ----------- | ------------------------- |
| `--color-border`            | `#00000014` | `#ffffff1A` | Default hairline          |
| `--color-border-emphasized` | `#d4d4d4`   | `#525252`   | Dividers, emphasized edge |
| `--color-border-control`    | `#848484`   | `#777777`   | Field / checkbox edge     |

### Status

| Status  | Fill (`--color-*`)    | On fill               | Muted fill (`-muted`)   | Text (`--color-text-*`) |
| ------- | --------------------- | --------------------- | ----------------------- | ----------------------- |
| info    | `#0074e2` / `#6d9cfe` | `#ffffff` / `#111111` | `#b9d7ff` / `#88bcff3D` | `#0067ce` / `#a1caff`   |
| success | `#198100` / `#64af4c` | `#ffffff` / `#111111` | `#bce0bb` / `#90ca903D` | `#2f7d33` / `#90ca90`   |
| warning | `#ffce2f`             | `#111111`             | `#fae19e` / `#e2b6233D` | `#836700` / `#eec448`   |
| error   | `#c9303a` / `#ff705d` | `#ffffff` / `#111111` | `#ffc4be` / `#ff98903D` | `#c0262c` / `#ffaea7`   |

## 3. Typography Rules

### Font Families

- **Heading / Body**: `Figtree`, fallback: the platform system font (San Francisco / Roboto)
- **Code**: the platform monospace font (`font-mono`)
- Astryx never loads font files, and this template does not bundle Figtree yet — text renders in the
  system font. To adopt Figtree, load it with `expo-font` (already a config plugin in `app.config.ts`).
  Figtree has no Korean glyphs — 한글은 시스템 폰트로 표시된다.

### Hierarchy

Scale is `round(14 × 1.2^step)` on a 14px base. Weights: 400 / 500 / 600 / 700.

| Role       | Size | Weight | Line Height |
| ---------- | ---- | ------ | ----------- |
| Display 1  | 42px | 600    | 1.24        |
| Display 2  | 35px | 600    | 1.26        |
| Display 3  | 29px | 600    | 1.24        |
| H1         | 24px | 600    | 1.33        |
| H2         | 20px | 600    | 1.4         |
| H3 / Large | 17px | 600    | 1.41        |
| H4         | 14px | 600    | 1.43        |
| H5         | 12px | 600    | 1.67        |
| H6         | 10px | 600    | 1.6         |
| Body       | 14px | 400    | 1.43        |
| Label      | 14px | 500    | 1.43        |
| Supporting | 12px | 400    | 1.67        |

This template keeps Tailwind's default size scale (16px body) and takes only the family, weights, and
"no negative tracking" rule from Astryx.

## 4. Component Stylings

### Buttons

- Height: 28px (sm) / 32px (md) / 36px (lg) — `--size-element-*`. These are below the 44pt touch
  target; use `lg` for primary actions and extend smaller controls with `hitSlop`.
- Radius: 12px (`--radius-element`)
- **Primary**: `--color-accent` background, `--color-on-accent` text
- **Ghost / Secondary**: transparent or `--color-neutral` background, `--color-text-primary` text
- **Destructive**: `--color-error` background, `--color-on-error` text

### Badges

- Muted status fill + matching status text (e.g. success: `#bce0bb` bg, `#00490b` text; dark `#90ca903D` / `#90ca90`)
- Radius: 8px (`--radius-inner`)

### Cards

- `--color-background-surface` on the body background, 16px radius (`--radius-container`), no border needed

### Pressed & Focus

- Touch has no hover: show the pressed state with `--color-neutral` (`active:`), not opacity alone
- Focus ring (`2px solid var(--color-accent)`, offset 3px) applies to web and hardware keyboards only

## 5. Layout Principles

### Spacing

`--spacing-{n}` = `n × 4px`: 0, 0.5 (2px), 1 (4px), 1.5 (6px), 2 (8px), 3 (12px), 4 (16px), 5 (20px),
6 (24px), 7 (28px), 8 (32px), 9 (36px), 10 (40px), 11 (44px), 12 (48px). Same steps as Tailwind's
spacing scale.

### Border Radius

| Token                | Value  | Use                   |
| -------------------- | ------ | --------------------- |
| `--radius-inner`     | 8px    | Badges, nested items  |
| `--radius-element`   | 12px   | Buttons, fields       |
| `--radius-container` | 16px   | Cards, menus, dialogs |
| `--radius-page`      | 32px   | Sheets, page shells   |
| `--radius-full`      | 9999px | Avatars, pills        |

Respect safe-area insets on every screen; content widths (640px text, 960px mixed) apply to tablet and web.

## 6. Depth & Elevation

Astryx names three levels (`--shadow-low`, `--shadow-med`, `--shadow-high`) but does not publish their
values. This template uses:

- Subtle: `rgba(0,0,0,0.03) 0px 4px 24px`
- Micro: `rgba(16,24,40,0.04) 0px 1px 4px`
- Toast: Subtle at 0.08 + Micro

### Motion

- Duration: fast 175ms, medium 410ms, slow 975ms, exit 175ms
- Easing: standard / entrance / move `cubic-bezier(0.24, 1, 0.4, 1)`, exit `cubic-bezier(0.3, 0, 0.6, 0.6)`
- Implement with `react-native-reanimated` (`Easing.bezier`); honor the OS reduce-motion setting

## 7. Do's and Don'ts

### Do

- Use the neutral accent for the one primary action on a screen
- Put content on surface cards over the body background
- Apply 12px radius on buttons and fields, 16px on cards
- Use status colors only to convey status

### Don't

- Don't introduce a brand color or colored CTAs
- Don't hard-code hex values in components — use the theme tokens
- Don't use bold (700) with negative tracking for headings — headings are 600
- Don't use pill buttons

## 8. Responsive Behavior

Astryx defines no breakpoint tokens. The app is phone-first: one region, full width. Use Tailwind's
default breakpoints (640 / 768 / 1024 / 1280 / 1536px) only for tablet and web — two regions from
768px, three above 1024px.

## 9. Agent Prompt Guide

### NativeWind Mapping

The app consumes Astryx through the `@theme` block in `src/app/global.css`. NativeWind applies dark
values with the `dark:` prefix (see [NativeWind / Styling](../agents/libs/nativewind.md)), so every
color token has a `-dark` twin and is always written as a pair: `bg-body dark:bg-body-dark`.

| Utility (light + `dark:…-dark`)           | Astryx token                             | Light                 | Dark                  |
| ----------------------------------------- | ---------------------------------------- | --------------------- | --------------------- |
| `bg-body` (screen background)             | `--color-background-body`                | `#f1f1f1`             | `#1b1b1b`             |
| `bg-surface` (cards, toast, tab bar)      | `--color-background-surface`             | `#ffffff`             | `#262626`             |
| `bg-accent` / `text-accent`               | `--color-accent` / `--color-text-accent` | `#1b1b1b`             | `#f1f1f1`             |
| `text-on-accent`                          | `--color-on-accent`                      | `#ffffff`             | `#111111`             |
| `bg-accent-muted` (busy / muted fill)     | `--color-accent-muted`                   | `#d4d4d4`             | `#474747`             |
| `bg-error` / `text-on-error` (tab badge)  | `--color-error` / `--color-on-error`     | `#c9303a` / `#ffffff` | `#ff705d` / `#111111` |
| `text-content`                            | `--color-text-primary`                   | `#000000`             | `#ffffff`             |
| `text-content-secondary`                  | `--color-text-secondary`                 | `#474747`             | `#9e9e9e`             |
| `border-divider`                          | `--color-border-emphasized`              | `#d4d4d4`             | `#525252`             |
| `rounded-inner` / `element` / `container` | `--radius-inner / element / container`   | 8 / 12 / 16px         | same                  |

Only the tokens the app uses are registered; add status, disabled, and other tokens to `@theme` (with
a `-dark` twin) when a screen first needs them.

Colors passed as props (navigation `tabBarStyle`, `ActivityIndicator`, icon `color`, …) cannot use
classes; take the value from the tables in section 2 for the active scheme (`useColorScheme` from
`nativewind`).

### Quick Color Reference

- Accent: `#1b1b1b` / `#f1f1f1`
- Text: `#000000` / `#ffffff`
- Secondary text: `#474747` / `#9e9e9e`
- Screen background: `#f1f1f1` / `#1b1b1b`
- Surface: `#ffffff` / `#262626`

### Example Component Prompts

- "Create a home screen: `bg-body dark:bg-body-dark` inside the safe area, one
  `bg-surface dark:bg-surface-dark rounded-container p-4` card. Title `text-2xl font-semibold`, no
  negative tracking. Primary button: `bg-accent dark:bg-accent-dark rounded-element`, label
  `text-on-accent dark:text-on-accent-dark`."
