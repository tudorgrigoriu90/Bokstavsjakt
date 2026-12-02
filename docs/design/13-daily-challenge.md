# 13 · Daily challenge (intro, play, results, leaderboard)

- **Route:** `/daily` (intro → play → results), `/daily/leaderboard`
- **Requirements:** FR-070–FR-073, FR-075, OQ-11 (90 s), ADR-0005 (reminders)
- **API:** `get_daily`, `submit_daily`, `get_daily_leaderboard`

## Wireframe

Intro:

```text
+----------------------------------------+
| ←  Dagens utmaning                     |
|========================================|
|           måndag 1 december            |
|              +--------+                |
|              |   R    |                |  <- LetterTile xl (shown before start;
|              +--------+                |     the letter is the same for everyone)
|  Samma bokstav och 8 kategorier för    |
|  alla i Sverige. Ett försök per dag.   |
|  Ovanliga svar ger mest poäng.         |
|  🔥 Svit: 4 dagar                      |
|  +----------------------------------+  |
|  |             STARTA               |  |  <- primary; play screen = 08 layout
|  +----------------------------------+  |     with 90 s timer and no STOPP rule
+----------------------------------------+
```

Results:

```text
+----------------------------------------+
| ←  Dagens resultat                     |
|========================================|
|        R · 62 p · plats 1 204          |  <- h1
|  Stad    Rättvik     ✓ 10 p  sällsynt  |
|  Land    Rumänien    ✓ 4 p   vanligt   |
|  Djur    Ren         ✓ 7 p             |
|  Växt    Ros         ✓ 4 p             |
|  Yrke    Rörmokare   ✓ 7 p             |
|  Sak     Rivjärn     ✕ 0 p   okänt ord |
|  Poängen kan ändras när fler spelar.   |
|  Slutresultat vid midnatt.             |
|  +---------------+ +----------------+  |
|  |     DELA      | |  TOPPLISTA     |  |
|  +---------------+ +----------------+  |
+----------------------------------------+
```

Leaderboard:

```text
+----------------------------------------+
| ←  Topplista                           |
|========================================|
|  [Sverige | Vänner]                    |
|  1  Ugglan         78 p                |
|  2  Rasmus         76 p                |
|  …  (top 100, virtualised)             |
|  ------------------------------------  |
|  1204  Kim (du)     62 p               |  <- my row pinned at the bottom
+----------------------------------------+
```

## Copy (sv)

| Key                    | sv                                                                           | en                                                                              |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `daily.title`          | Dagens utmaning                                                              | Daily challenge                                                                 |
| `daily.intro`          | Samma bokstav och {count} kategorier för alla i Sverige. Ett försök per dag. | The same letter and {count} categories for everyone in Sweden. One try per day. |
| `daily.rarityHint`     | Ovanliga svar ger mest poäng.                                                | Rare answers score the most.                                                    |
| `daily.streak`         | Svit: {count} dagar                                                          | Streak: {count} days                                                            |
| `daily.start`          | Starta                                                                       | Start                                                                           |
| `daily.submit`         | Skicka in                                                                    | Submit                                                                          |
| `daily.resultsTitle`   | Dagens resultat                                                              | Today's results                                                                 |
| `daily.summary`        | {letter} · {points} p · plats {rank}                                         | {letter} · {points} pts · rank {rank}                                           |
| `daily.rarity.rare`    | sällsynt                                                                     | rare                                                                            |
| `daily.rarity.common`  | vanligt                                                                      | common                                                                          |
| `daily.unknownWord`    | okänt ord                                                                    | unknown word                                                                    |
| `daily.provisional`    | Poängen kan ändras när fler spelar. Slutresultat vid midnatt.                | Points may change as more people play. Final at midnight.                       |
| `daily.share`          | Dela                                                                         | Share                                                                           |
| `daily.leaderboard`    | Topplista                                                                    | Leaderboard                                                                     |
| `daily.tab.sweden`     | Sverige                                                                      | Sweden                                                                          |
| `daily.tab.friends`    | Vänner                                                                       | Friends                                                                         |
| `daily.friends.optIn`  | Visa dig för personer du spelat med de senaste 30 dagarna?                   | Show yourself to people you played with in the last 30 days?                    |
| `daily.friends.empty`  | Inga vänner här än. Spela ett rum så dyker de upp.                           | No friends here yet. Play a room and they'll appear.                            |
| `daily.alreadyPlayed`  | Du har spelat idag. Ny utmaning vid midnatt!                                 | You've played today. New challenge at midnight!                                 |
| `daily.reminder.title` | Påminnelse varje dag                                                         | Daily reminder                                                                  |
| `daily.reminder.offer` | Vill du få en påminnelse kl. {time}?                                         | Want a reminder at {time}?                                                      |
| `notification.daily`   | Dagens utmaning väntar! Bokstaven är redo.                                   | Today's challenge is waiting! The letter is ready.                              |
| `notification.streak`  | Din svit tar slut i kväll – hinner du en runda?                              | Your streak ends tonight – time for a round?                                    |

## States

- **Not played:** intro. **Played:** opening `/daily` goes to results with `daily.alreadyPlayed`.
- **Submitting:** "Skicka in" loading; offline → answers kept locally and retried with the
  idempotency key; `already_played` → results; `wrong_day` (played across midnight) →
  `error.wrong_day` and reload.
- **Provisional vs final:** before midnight `daily.provisional`; after, the caption disappears.
- **Leaderboard loading:** skeleton rows; **friends empty / not opted in:** `daily.friends.optIn`
  with a toggle, or `daily.friends.empty` with an ornament leaf.
- **Reminder offer:** after the first completed daily, a one-time sheet `daily.reminder.offer`
  (default 18:00) — local notification (ADR-0005); never shown again if declined.

## Accessibility

- Results rows: "Stad, Rättvik, giltigt, 10 poäng, sällsynt".
- Leaderboard tabs are a tab list; my pinned row is reachable and labelled "Din placering".

## Tokens and components

`TopBar`, `LetterTile xl`, answering layout from 08 (no STOPP), rows with ✓/✕ icons and
`Badge known`, `SegmentedControl`, virtualised list, `Button primary/secondary`, `Sheet`.
