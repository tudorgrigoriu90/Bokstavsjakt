# Dark theme (Folkkonst, night)

- **Story:** BJ-123 · **Requirements:** PRD §9.2, NFR-ACC-2 · **Tokens:** [tokens.json](tokens.json)

The dark theme is the same folk-art family seen at a summer-night table: a **deep folk-blue
background** (Allmogeblå at night) instead of linen, **linen text**, and the same **Dalaröd** and
**Vete** accents. It is not an inverted light theme: the brand fills (Dalaröd buttons and letter
tile, Allmogeblå top bar, Vete secondary buttons) keep their exact light values so the game is
recognisable in both modes, and only surfaces, text and state tints change.

## Principles

1. **Brand fills stay identical.** `primary`, `secondary`, `accent` and their `on*` colours are the
   same in both themes (all ≥ 6.5:1 with their labels).
2. **Surfaces step up in lightness** for elevation: `background` `#13233D` → `surface` `#1C3152`
   (cards, fields, sheets) → `surfaceAlt` `#273F66` (pressed rows, "my row", tracks). No pure
   black (avoids smearing on OLED and keeps the folk-blue feel).
3. **Outlines turn light.** The hand-printed outline becomes linen-grey `#E8DCC6`, so buttons and
   cards keep their printed edge. The hard `4 4 0` shadow stays, in near-black `#070D18`; on the
   dark background it reads as a subtle depth cue, and the light outline carries the shape.
4. **State tints are dark fills with light text:** "✓ Känt ord" `#BFE6B6` on `#1E3B22`, report /
   invalid `#FFB8AE` on `#4D1C1A`. Red text is never used on the blue background except the
   lightened `dangerText`.
5. **Links and focus** get their own tokens because Allmogeblå text would vanish on folk-blue:
   `link` `#A9C8F5`, `focus` ring in Vete `#F2C14E`.
6. **The timer** turns `timerLow` (`#FF8A7A` in dark) in the last 10 s, since Dalaröd on the dark
   track is too weak (1.6:1). The wheat timer fill on the light track is below 3:1, so the timer
   bar always has a `border.thin` outline and the remaining time is always shown as text; the bar
   is never the only way to read the time (WCAG 1.4.11 does not apply to redundant graphics).
7. **Never colour alone** (NFR-ACC-2): valid/invalid/reported always carry an icon (✓ ✕ ⚑) and a
   word ("Räknas", "Räknas inte", "Rapporterad"), in both themes. See `Badge` in
   [components.md](components.md).
8. **Ornaments** use `accent`, `success` and `primary` on dark surfaces; they are decorative and
   never behind text.
9. **Theme choice:** Settings → "Mörkt läge" Auto (follows the system, default) / Ljust / Mörkt.

## Token values

| Token          | Light     | Dark      | Notes                          |
| -------------- | --------- | --------- | ------------------------------ |
| `background`   | `#F7F1E6` | `#13233D` | Linne → deep folk-blue         |
| `surface`      | `#FFFCF5` | `#1C3152` | Cards, fields, sheets          |
| `surfaceAlt`   | `#EFE5D3` | `#273F66` | Pressed, my row, tracks        |
| `text`         | `#2A1E17` | `#F7F1E6` | Tjära → Linne                  |
| `textMuted`    | `#6A584C` | `#CDBFA9` | Labels, captions               |
| `primary`      | `#B3261E` | `#B3261E` | Dalaröd, unchanged             |
| `onPrimary`    | `#FFFFFF` | `#FFFFFF` |                                |
| `secondary`    | `#234E8C` | `#234E8C` | Allmogeblå, unchanged (TopBar) |
| `onSecondary`  | `#FFFFFF` | `#FFFFFF` |                                |
| `accent`       | `#F2C14E` | `#F2C14E` | Vete, unchanged                |
| `onAccent`     | `#2A1E17` | `#2A1E17` |                                |
| `success`      | `#3F7D3A` | `#7CC473` | Icons, leaves                  |
| `successBg`    | `#E1EEDC` | `#1E3B22` | Känt ord badge                 |
| `successText`  | `#2F6029` | `#BFE6B6` |                                |
| `dangerBg`     | `#F6DCD9` | `#4D1C1A` | Report / invalid               |
| `dangerText`   | `#8E1D17` | `#FFB8AE` |                                |
| `link`         | `#234E8C` | `#A9C8F5` | Links                          |
| `outline`      | `#2A1E17` | `#E8DCC6` | Printed outlines               |
| `shadow`       | `#2A1E17` | `#070D18` | Hard offset shadow             |
| `focus`        | `#234E8C` | `#F2C14E` | Focus ring                     |
| `disabledBg`   | `#E4DACA` | `#2C3F5E` |                                |
| `disabledText` | `#6A584C` | `#B4BDCC` |                                |
| `scrim`        | `#2A1E17` | `#000000` | At `opacity.scrim` 72 %        |
| `timerLow`     | `#B3261E` | `#FF8A7A` | Timer fill, last 10 s          |

## Contrast table (computed)

WCAG 2.1 contrast ratios computed by `scripts/check-docs.mjs` from `tokens.json`; `npm run verify`
fails if a pair drops below its minimum or if this table is out of date (regenerate with
`node scripts/check-docs.mjs --contrast-table`). Text pairs need ≥ 4.5:1 (we hold all text,
including large text, to 4.5:1); non-text UI parts (outlines, focus ring, icons, timer) need ≥ 3:1.
The APP track's token contrast test (BJ-118) reads the same `contrastPairs` from `tokens.json`.

<!-- prettier-ignore -->
| Use | Pair | Min | Light | Dark | Pass |
| --- | ---- | --- | ----- | ---- | ---- |
| Body text | `text` on `background` | 4.5 | 14.41 | 13.99 | ✓ |
| Text on cards and fields | `text` on `surface` | 4.5 | 15.81 | 11.60 | ✓ |
| Text on pressed rows / my row | `text` on `surfaceAlt` | 4.5 | 12.97 | 9.39 | ✓ |
| Labels and captions | `textMuted` on `background` | 4.5 | 6.00 | 8.70 | ✓ |
| Helper text in cards and fields | `textMuted` on `surface` | 4.5 | 6.58 | 7.22 | ✓ |
| Captions on pressed rows | `textMuted` on `surfaceAlt` | 4.5 | 5.40 | 5.84 | ✓ |
| STOPP, primary buttons, LetterTile | `onPrimary` on `primary` | 4.5 | 6.54 | 6.54 | ✓ |
| TopBar title, selected chips, Pro badge | `onSecondary` on `secondary` | 4.5 | 8.27 | 8.27 | ✓ |
| Secondary buttons, count/host badges, banners | `onAccent` on `accent` | 4.5 | 9.65 | 9.65 | ✓ |
| ✓ Känt ord badge | `successText` on `successBg` | 4.5 | 6.18 | 8.93 | ✓ |
| Rapportera / invalid answers | `dangerText` on `dangerBg` | 4.5 | 6.91 | 8.50 | ✓ |
| Inline errors on the background | `dangerText` on `background` | 4.5 | 7.99 | 9.52 | ✓ |
| Inline errors in cards and fields | `dangerText` on `surface` | 4.5 | 8.76 | 7.90 | ✓ |
| Links | `link` on `background` | 4.5 | 7.35 | 9.19 | ✓ |
| Links in cards | `link` on `surface` | 4.5 | 8.07 | 7.62 | ✓ |
| Disabled button label | `disabledText` on `disabledBg` | 4.5 | 4.88 | 5.60 | ✓ |
| Snackbar (inverted) | `background` on `text` | 4.5 | 14.41 | 13.99 | ✓ |
| Component outlines (non-text, WCAG 1.4.11) | `outline` on `background` | 3 | 14.41 | 11.59 | ✓ |
| Field outlines on cards (non-text) | `outline` on `surface` | 3 | 15.81 | 9.61 | ✓ |
| Focus ring (non-text) | `focus` on `background` | 3 | 7.35 | 9.37 | ✓ |
| Valid ✓ icon (non-text) | `success` on `surface` | 3 | 4.87 | 6.21 | ✓ |
| Timer fill in the last 10 s (non-text) | `timerLow` on `surfaceAlt` | 3 | 5.23 | 4.61 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck1` | 4.5 | 11.93 | 8.80 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck1` | 4.5 | 4.97 | 5.47 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck2` | 4.5 | 13.15 | 8.29 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck2` | 4.5 | 5.48 | 5.16 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck3` | 4.5 | 12.37 | 7.91 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck3` | 4.5 | 5.15 | 4.92 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck4` | 4.5 | 12.29 | 8.09 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck4` | 4.5 | 5.12 | 5.04 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck5` | 4.5 | 12.32 | 8.27 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck5` | 4.5 | 5.13 | 5.14 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck6` | 4.5 | 11.74 | 9.04 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck6` | 4.5 | 4.89 | 5.62 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck7` | 4.5 | 12.59 | 7.51 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck7` | 4.5 | 5.24 | 4.67 | ✓ |
| Text on a pastel answer card (BJ-466) | `text` on `deck8` | 4.5 | 12.47 | 8.46 | ✓ |
| Hints on a pastel answer card (BJ-466) | `textMuted` on `deck8` | 4.5 | 5.19 | 5.27 | ✓ |
