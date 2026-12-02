# Core components (Folkkonst)

The "hand-printed" look of PRD §9.2: dark Tjära outlines, a hard offset shadow, 8–10 dp corners,
flat fills, no gradients, no blur. Every component takes `accessibilityLabel` (Swedish, from i18n)
and sets `accessibilityRole`. Every interactive component has a hit area ≥ 48 × 48 dp.

## Tokens

The token names used across `docs/design/`. Values for light and dark live in
[tokens.json](tokens.json) (the app imports it); the light values below are the PRD §9.2 values,
dark values are in [dark-theme.md](dark-theme.md). Besides the rows below, `color.link`
(links; `#234E8C` light) and `color.timerLow` (timer fill in the last 10 s; `#B3261E` light) exist
because their dark values differ from `secondary` / `primary`.

| Token                                                      | Light                               | Use                                                         |
| ---------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------- |
| `color.primary`                                            | `#B3261E`                           | Dalaröd: STOPP, LetterTile, active field border             |
| `color.onPrimary`                                          | `#FFFFFF`                           | Text/icons on Dalaröd                                       |
| `color.secondary`                                          | `#234E8C`                           | Allmogeblå: TopBar, links, selected chips                   |
| `color.onSecondary`                                        | `#FFFFFF`                           | Text/icons on Allmogeblå                                    |
| `color.accent`                                             | `#F2C14E`                           | Vete: secondary buttons, timer fill, wheat stripe, ring     |
| `color.onAccent`                                           | `#2A1E17`                           | Text on Vete                                                |
| `color.success`                                            | `#3F7D3A`                           | Löv: valid icon, decorative leaves                          |
| `color.successBg`                                          | `#E1EEDC`                           | "✓ Känt ord" badge background, valid row tint               |
| `color.successText`                                        | `#2F6029`                           | Text on `successBg`                                         |
| `color.background`                                         | `#F7F1E6`                           | Linne: app background                                       |
| `color.surface`                                            | `#FFFCF5`                           | Cards, sheets, text fields                                  |
| `color.surfaceAlt`                                         | `#EFE5D3`                           | Pressed rows, timer track, segmented control track          |
| `color.text`                                               | `#2A1E17`                           | Tjära: body text, outlines, shadows                         |
| `color.textMuted`                                          | `#6A584C`                           | Labels, captions, helper text                               |
| `color.outline`                                            | `#2A1E17`                           | 2–3 dp component outlines                                   |
| `color.shadow`                                             | `#2A1E17`                           | Hard offset shadow                                          |
| `color.dangerBg`                                           | `#F6DCD9`                           | "Rapportera" active, invalid answer tint, error banners     |
| `color.dangerText`                                         | `#8E1D17`                           | Text on `dangerBg`, inline errors                           |
| `color.focus`                                              | `#234E8C`                           | 3 dp focus ring (keyboard / switch access)                  |
| `color.disabledBg`                                         | `#E4DACA`                           | Disabled button fill                                        |
| `color.disabledText`                                       | `#6A584C`                           | Disabled button label                                       |
| `color.scrim`                                              | `#2A1E17`                           | Overlay behind dialogs and the STOPP overlay (at 72 %)      |
| `space.1` … `space.7`                                      | 4 8 12 16 24 32 48 dp               | Spacing scale                                               |
| `radius.sm` / `radius.md` / `radius.lg` / `radius.pill`    | 8 / 10 / 16 / 999 dp                | Corners                                                     |
| `border.thin` / `border.thick`                             | 2 / 3 dp                            | Outlines (thick on buttons and the LetterTile)              |
| `shadow.hard`                                              | `4 4 0` `color.shadow`              | Buttons (primary, secondary), LetterTile, Cards when raised |
| `size.tap`                                                 | 48 dp                               | Minimum hit area                                            |
| `size.button`                                              | 56 dp                               | Primary/secondary button height                             |
| `font.heading`                                             | Rubik 800 / 700                     | Headings, buttons, LetterTile, scores                       |
| `font.body`                                                | Nunito Sans 400 / 600 / 800         | UI text                                                     |
| `fontSize.display` `h1` `h2` `h3` `body` `label` `caption` | 96 / 28 / 22 / 18 / 16 / 14 / 13 sp | All scale with system font size (≤ 200 %)                   |
| `motion.fast` / `motion.normal` / `motion.reveal`          | 120 / 220 / 1600 ms                 | Reduced motion: 0 / 0 / 300 ms fade                         |

## Button

```text
  ┌──────────────────────────────────┐
  │           SKAPA RUM              │▌   ← 56 dp, radius.md, border.thick outline
  └──────────────────────────────────┘▌
   ▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀   ← shadow.hard: 4 dp right, 4 dp down, no blur
```

| Variant     | Fill             | Label              | Outline + shadow         | Use                             |
| ----------- | ---------------- | ------------------ | ------------------------ | ------------------------------- |
| `primary`   | `color.primary`  | `color.onPrimary`  | `color.outline`, hard    | One per screen: the main action |
| `secondary` | `color.accent`   | `color.onAccent`   | `color.outline`, hard    | Alternative main action         |
| `tertiary`  | `color.surface`  | `color.text`       | `color.outline`, none    | Cancel, less important actions  |
| `danger`    | `color.dangerBg` | `color.dangerText` | `color.dangerText`, none | Leave room, delete data         |
| `link`      | transparent      | `color.link`       | none (underlined)        | "Läs mer", inline links         |

- Label: `font.heading` 700, `fontSize.h3`, sentence case in copy, rendered **uppercase** only for
  `primary` and `secondary` (style, not copy — screen readers read the copy).
- **Pressed:** the button moves 4 dp right and 4 dp down and the shadow disappears ("pressed into
  paper"), 120 ms. Reduced motion: no movement, the fill darkens 8 %.
- **Disabled:** `color.disabledBg` / `color.disabledText`, no shadow, `accessibilityState.disabled`.
  A disabled primary button always has a visible reason next to it (e.g. "Fyll i alla fält").
- **Loading:** label replaced by a 3-dot pulse; width does not change; `accessibilityState.busy`.
- Optional leading icon (24 dp). Full-width in the bottom zone; min width 120 dp elsewhere.
- Props: `variant`, `label`, `onPress`, `disabled`, `loading`, `icon?`, `accessibilityHint?`.

## LetterTile

```text
        ╭────────────╮      ← outer wheat ring: color.accent, 6 dp
        │ ┌────────┐ │
        │ │        │ │      ← tile: color.primary, radius.lg, border.thick color.outline
        │ │   Ö    │ │      ← font.heading 800, fontSize.display, color.onPrimary
        │ │        │ │
        │ └────────┘ │▌     ← shadow.hard
        ╰────────────╯
```

- Sizes: `xl` 160 dp (letter reveal), `md` 64 dp (answering header), `sm` 40 dp (lists, share card).
- The letter is always the **upper-case Swedish letter** (`Å`, `Ä`, `Ö` are never drawn as A/O
  with marks added; use the font glyph).
- `accessibilityRole="text"`, label `"Bokstaven {letter}"` (`a11y.letterTile`).

## TopBar

```text
┌────────────────────────────────────────┐
│ ←   Skapa rum                      ⋮   │  ← 56 dp, color.secondary, title color.onSecondary
├════════════════════════════════════════┤  ← wheat stripe: 4 dp color.accent
│                                        │     + 1 dp color.outline line under it
```

- Title: `font.heading` 700, `fontSize.h2`, left-aligned after the back button.
- Back button (48 dp hit area), label `a11y.back` "Tillbaka". Optional right action (icon button).
- The status bar area above the TopBar uses `color.secondary` too (light status-bar icons).
- In-game screens (07–10) use the compact `TopBar` variant: 48 dp, no back arrow (leaving is in a
  menu with confirmation).

## TextField

```text
  Smeknamn                              ← label: font.body 600, fontSize.label, color.textMuted
  ┌──────────────────────────────────┐
  │ Alex                         8/16│  ← 56 dp, color.surface, border.thin color.outline
  └──────────────────────────────────┘     focused: border.thick color.primary
  Minst 2 tecken.                       ← helper / error (error: color.dangerText + ⚠ icon)
```

- Text `font.body` 400, `fontSize.body`, `color.text`. Placeholder `color.textMuted`.
- Counter on the right when a max length exists. Error state: `border.thick color.dangerText`,
  error text below with an icon (never colour alone, NFR-ACC-2).
- Swedish keyboard friendly: `autoCorrect` allowed, `autoCapitalize="sentences"` for answers,
  `"characters"` for room codes; never filter å/ä/ö (NFR-COMP-3).
- `accessibilityLabel` = the visible label; errors are announced (`accessibilityLiveRegion`).

## Card

- `color.surface`, `border.thin color.outline`, `radius.md`, padding `space.4`.
- `raised` variant adds `shadow.hard` (used for tappable cards such as the Home tiles).
- Pressed: `color.surfaceAlt` fill (tappable cards only).

## Badge

Small pill, `radius.pill`, height 24 dp (hit area not required unless tappable),
`font.body` 800, `fontSize.caption`, always icon + text:

| Variant    | Look                                       | Text              |
| ---------- | ------------------------------------------ | ----------------- |
| `known`    | `color.successBg` / `color.successText`, ✓ | "✓ Känt ord"      |
| `count`    | `color.accent` / `color.onAccent`          | "×3"              |
| `host`     | `color.accent` / `color.onAccent`, crown   | "Värd"            |
| `pro`      | `color.secondary` / `color.onSecondary`    | "Pro"             |
| `invalid`  | `color.dangerBg` / `color.dangerText`, ✕   | "Räknas inte"     |
| `reported` | `color.dangerBg` / `color.dangerText`, ⚑   | "Rapporterad"     |
| `override` | `color.surfaceAlt` / `color.text`, ✎       | "Värden godkände" |

## Avatar

- Circle, sizes 32 / 40 / 56 / 96 dp, `border.thin color.outline`, `color.surfaceAlt` behind the
  illustration. Avatars are the original set (≥ 24, BJ content track); the id maps to an image.
- Optional status dot (12 dp, bottom-right, outlined): connected = `color.success` + label,
  disconnected = `color.textMuted` hollow dot. The dot is never the only signal: rows also say
  "Frånkopplad" in text.
- Host: a small wheat crown badge on the top-left. `accessibilityLabel`: `"{nickname}, värd"`.

## Other shared pieces

- **Chip** (toggle): 40 dp visual / 48 dp hit, `radius.pill`, outline; selected = `color.secondary`
  fill + ✓ icon + `color.onSecondary`. Used for letters, time presets, categories.
- **SegmentedControl**: track `color.surfaceAlt`, selected segment `color.surface` with outline.
- **Toggle row**: 56 dp row, label left, native `Switch` right (track `color.secondary` when on).
- **Stepper**: `−` / value / `+`, 48 dp buttons, for rounds and max players.
- **ProgressBar / Timer**: 12 dp, track `color.surfaceAlt`, fill `color.accent`, outline
  `border.thin`; the last 10 s fill `color.timerLow` and the remaining seconds are shown as text.
- **Sheet / Dialog**: `color.surface`, `radius.lg` top corners, scrim `color.scrim` at 72 %. Actions
  stacked at the bottom (primary last, nearest the thumb).
- **Snackbar**: bottom, above the primary button, `color.text` background / `color.background` text,
  4 s, announced politely.
- **Ornament**: original painted flower/leaf SVGs (`ornament.flower`, `ornament.leaf`,
  `ornament.wreath`), decorative only (`importantForAccessibility="no"`).
