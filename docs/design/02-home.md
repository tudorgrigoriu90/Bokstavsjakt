# 02 · Home

- **Route:** `/` (Expo Router `app/app/index.tsx`)
- **Requirements:** FR-010, FR-012 (v1.1), FR-073, §9.1 thumb-first

## Wireframe

```text
+----------------------------------------+
| Kubi                (Av) ⚙      |  <- TopBar: wordmark; avatar → Profile (16),
|========================================|     gear → Settings (17); 48dp each
|                                        |
|  +----------------------------------+  |
|  | Dagens utmaning        🔥 4 dagar |  |  <- Card raised, tappable → 13
|  |  +---+  Bokstaven idag: R         |  |
|  |  | R |  8 kategorier · 90 s       |  |
|  |  +---+  Spela nu ›                |  |
|  +----------------------------------+  |
|  +----------------+ +---------------+  |
|  | Öva själv      | | Butik         |  |  <- two Cards raised: → 14, → 15
|  | Mot klockan    | | Pro & paket   |  |
|  +----------------+ +---------------+  |
|                                        |
|  Senaste rum (v1.1)                    |
|  KX7P2M · Familjen        Gå med ›     |  <- up to 5 rows, 56dp (FR-012)
|                                        |
|  +----------------------------------+  |
|  |            SKAPA RUM             |  |  <- Button primary (bottom zone)
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |         GÅ MED MED KOD           |  |  <- Button secondary
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                       | sv                               | en                               |
| ------------------------- | -------------------------------- | -------------------------------- |
| `home.title`              | Kubi                             | Kubi                             |
| `home.createRoom`         | Skapa rum                        | Create room                      |
| `home.joinRoom`           | Gå med med kod                   | Join with code                   |
| `home.daily.title`        | Dagens utmaning                  | Daily challenge                  |
| `home.daily.letter`       | Bokstaven idag: {letter}         | Today's letter: {letter}         |
| `home.daily.meta`         | {count} kategorier · {seconds} s | {count} categories · {seconds} s |
| `home.daily.play`         | Spela nu                         | Play now                         |
| `home.daily.played`       | Klar för idag · {points} p       | Done for today · {points} pts    |
| `home.daily.streak_one`   | 🔥 {count} dag                   | 🔥 {count} day                   |
| `home.daily.streak_other` | 🔥 {count} dagar                 | 🔥 {count} days                  |
| `home.solo.title`         | Öva själv                        | Practise solo                    |
| `home.solo.subtitle`      | Mot klockan                      | Against the clock                |
| `home.store.title`        | Butik                            | Shop                             |
| `home.store.subtitle`     | Pro och paket                    | Pro and packs                    |
| `home.recent.title`       | Senaste rum                      | Recent rooms                     |
| `home.recent.rejoin`      | Gå med                           | Join                             |
| `a11y.home.profile`       | Din profil                       | Your profile                     |
| `a11y.home.settings`      | Inställningar                    | Settings                         |
| `a11y.home.streak`        | Svit: {count} dagar i rad        | Streak: {count} days in a row    |

**Store tile aura (BJ-469, owner's variant A, 2026-12-13).** For players without Pro the store tile sits in a golden aura (`accent` border and glow) that breathes once every 3 s, and its title reads "✦ Butik" (the ✦ is decoration; the button's name stays "Butik. Pro och paket"). With reduced motion the aura is still. Pro players see the plain tile. Home only, never in play, validation or on the podium (FR-124).

## States

- **Loading daily:** the daily card shows a skeleton (two grey lines, no letter) for ≤ 1 s;
  the buttons are usable immediately.
- **Daily played:** card shows `home.daily.played` and "Se resultat ›"; tap → 13 results.
- **Daily unavailable / offline:** card shows "Dagens utmaning laddas när du är online"
  (`home.daily.offline`, sv / en "Today's challenge loads when you're online"); Solo still works.
- **No recent rooms:** the "Senaste rum" section is hidden (not an empty state).
- **Update recommended** (NFR-REL-6 soft): a dismissible banner above the daily card:
  "En ny version finns. Uppdatera" (`home.updateBanner`). Hard block → 19 `versionTooOld`.
- **Banned:** creating/joining shows the 19 `banned` state; daily and solo still work.
- **Store card** is the only upsell surface on Home; no badges, no "rea".

- **New player** (BJ-481): until the first finished game (solo, daily, pass-and-play or a room)
  a card "Första gången här?" (`home.firstTime.*`) sits above the daily card and opens solo
  practice. Players from older builds with a solo best, a daily result or a recent room skip it.

## Accessibility

- Order: profile, settings, daily card, solo, store, recent rooms, Skapa rum, Gå med.
- The daily card is one button: label `"Dagens utmaning, bokstaven {letter}, {streak}. Spela nu"`.
- Streak flame emoji is hidden from TalkBack; `a11y.home.streak` is read instead.

## Tokens and components

`TopBar` (wordmark in `font.heading` 800), `Card raised`, `LetterTile sm`, `Avatar 32`,
`Button primary` + `Button secondary` stacked in the bottom zone (`space.3` gap), list rows 56 dp.
