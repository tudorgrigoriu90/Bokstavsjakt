# Design specs (Folkkonst)

These files are the **build spec for the app** (PRD §9, BJ-122). A UI story is _ready_ when its
screen is here (PRD §14.6). The APP track builds from them; when a screen changes in code, update
its file in the same push.

| File                           | What                                                                   |
| ------------------------------ | ---------------------------------------------------------------------- |
| [tokens.json](tokens.json)     | Design tokens, light + dark — **the app imports this file** (BJ-118)   |
| [dark-theme.md](dark-theme.md) | Dark theme rationale, token values and the computed contrast table     |
| [components.md](components.md) | Core components: Button, LetterTile, TopBar, TextField, Card, Badge, … |
| [copy-sv.md](copy-sv.md)       | Tone of voice, Swedish copy rules, i18n key conventions                |

## Screens (PRD §9.3)

| #   | Screen                                        | File                                           |
| --- | --------------------------------------------- | ---------------------------------------------- |
| 1   | Intro / onboarding (+ age, consent)           | [01-onboarding.md](01-onboarding.md)           |
| 2   | Home                                          | [02-home.md](02-home.md)                       |
| 3   | Create room (settings)                        | [03-create-room.md](03-create-room.md)         |
| 4   | Category picker (library, custom, saved sets) | [04-category-picker.md](04-category-picker.md) |
| 5   | Join (code / QR / password)                   | [05-join.md](05-join.md)                       |
| 6   | Lobby ("Rummet")                              | [06-lobby.md](06-lobby.md)                     |
| 7   | Letter reveal                                 | [07-letter-reveal.md](07-letter-reveal.md)     |
| 8   | Answering                                     | [08-answering.md](08-answering.md)             |
| 9   | STOPP / grace overlay                         | [09-stopp-overlay.md](09-stopp-overlay.md)     |
| 10  | Validation (per category)                     | [10-validation.md](10-validation.md)           |
| 11  | Round results                                 | [11-round-results.md](11-round-results.md)     |
| 12  | Game over / podium / share                    | [12-game-over.md](12-game-over.md)             |
| 13  | Daily challenge (play, results, leaderboard)  | [13-daily-challenge.md](13-daily-challenge.md) |
| 14  | Solo practice                                 | [14-solo-practice.md](14-solo-practice.md)     |
| 15  | Store (Pro, packs)                            | [15-store.md](15-store.md)                     |
| 16  | Profile and stats                             | [16-profile-stats.md](16-profile-stats.md)     |
| 17  | Settings, privacy, licences                   | [17-settings.md](17-settings.md)               |
| 18  | Report / block dialogs                        | [18-report-block.md](18-report-block.md)       |
| 19  | Error and empty states                        | [19-errors-empty.md](19-errors-empty.md)       |

## Conventions used in every screen file

- **Canvas:** phone portrait, 360 × 780 dp reference (5"–7", NFR-COMP-2). Wireframes are ASCII,
  about 40 characters wide; 1 character ≈ 9 dp. They show layout and hierarchy, not exact pixels.
- **Thumb-first (§9.1):** the primary action is always in the **bottom zone** (lower 40 % of the
  screen), usually a full-width `Button` 56 dp high pinned above the system navigation bar with a
  16 dp margin. Secondary actions sit next to or above it. Nothing important lives only in the top
  bar.
- **Tap targets ≥ 48 × 48 dp** for everything interactive, including icon buttons, chips, toggles
  and list rows. Visual size may be smaller (e.g. a 24 dp icon), the hit area may not.
- **Sections in each file:** `Wireframe`, `Copy (sv)` (i18n key → Swedish text, English second),
  `States` (loading / empty / error / variants), `Accessibility` (TalkBack labels in Swedish, roles,
  focus order, live regions), `Tokens and components`.
- **i18n keys** are the exact keys the app uses in `app/src/i18n/{sv,en}.ts` (`screen.element`).
  Placeholders use `{name}`. Plural forms use `_one` / `_other` suffixes. See
  [copy-sv.md](copy-sv.md).
- **Tokens** are referenced by name, e.g. `color.primary`, `space.4`, `radius.md`; the token list
  is in [components.md](components.md#tokens). Never hard-code a colour in a component.
- **Big rooms (50 players):** lists are virtualised (`FlatList`/`FlashList`), rows are 56 dp, and
  counters ("12/50 klara") replace per-person indicators where a list would scroll.
- **No upsell** on screens 07–12 (letter reveal to podium) — FR-124, OQ-25. Upsell keys
  (`upsell.*`) appear only on Home, Create room, Category picker, Store, Profile and the room-full
  error. `scripts/check-docs.mjs` enforces this.
- **Ornaments** (painted flowers and leaves, original) appear only on onboarding, empty states,
  the podium and seasonal skins; never behind text and never on the answering screen (§9.2).
- **Reduced motion** (NFR-ACC-4): every animation listed has a reduced-motion variant.
- **Original IP (§1.1):** layouts here are our own (top bar with a wheat stripe, letter tile,
  hand-printed buttons). Do not borrow any other game's layout, icons, colours or copy.
