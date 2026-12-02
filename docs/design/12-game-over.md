# 12 · Game over / podium / share

- **Route:** `/room/[id]` while `state = GAME_OVER`
- **Requirements:** FR-051, FR-075, §6.8, §9.1 (celebrate), FR-124 / OQ-25 (no upsell)
- **API:** `rematch` (host), `leave_room`

## Wireframe

```text
+----------------------------------------+
|  Slutresultat                      ⋮   |  <- TopBar (⋮: Rapportera spelare)
|========================================|
|      (flower wreath ornament)          |
|              (Av) Sam                  |
|     (Av) Kim  +------+  (Av) Alex      |
|     +------+  |  1   |                 |  <- podium blocks: 1 centre, 2 left,
|     |  2   |  | 312p |  +------+       |     3 right; wheat / blue / red fills
|     | 298p |  |      |  |  3   |       |
|     |      |  |      |  | 270p |       |
|  ---+------+--+------+--+------+---    |
|  4  (Av) Robin                 255     |  <- full leaderboard, rows 56dp
|  5  (Av) Love                  240     |
|  Visa omgång för omgång ›              |  <- → per-round detail sheet
|----------------------------------------|
|  +---------------+ +----------------+  |
|  |  DELA         | |  LÄMNA         |  |  <- secondary + tertiary
|  +---------------+ +----------------+  |
|  +----------------------------------+  |
|  |           SPELA IGEN             |  |  <- host: primary (rematch)
|  +----------------------------------+  |
+----------------------------------------+
```

Share card (image, 1080 × 1350, generated on device):

```text
+------------------------------+
|  Bokstavsjakt · 1 dec        |  <- wordmark + date
|  ===========================  |  <- wheat stripe
|  Bokstäver: R Ö S K A        |
|  1. Sam 312 p                |
|  2. Kim 298 p                |
|  3. Alex 270 p               |
|  🟩🟩🟨⬜🟩🟩🟨🟩            |  <- my per-category outcome, no answers
|  (leaf ornament)             |
+------------------------------+
```

## Copy (sv)

| Key                       | sv                                                     | en                                                       |
| ------------------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| `gameOver.title`          | Slutresultat                                           | Final results                                            |
| `gameOver.winner`         | {name} vann!                                           | {name} won!                                              |
| `gameOver.winnerYou`      | Du vann! Snyggt!                                       | You won! Nice!                                           |
| `gameOver.tie`            | Delad seger!                                           | Shared victory!                                          |
| `gameOver.rounds`         | Visa omgång för omgång                                 | Show round by round                                      |
| `gameOver.share`          | Dela                                                   | Share                                                    |
| `gameOver.leave`          | Lämna                                                  | Leave                                                    |
| `gameOver.rematch`        | Spela igen                                             | Play again                                               |
| `gameOver.waitingRematch` | Väntar på att {name} startar en ny match…              | Waiting for {name} to start a new game…                  |
| `gameOver.shareText`      | Bokstavsjakt {date} · {letters} · {points} p {squares} | Bokstavsjakt {date} · {letters} · {points} pts {squares} |
| `gameOver.reportPlayer`   | Rapportera spelare                                     | Report player                                            |
| `a11y.gameOver.podium`    | Pallen: etta {first}, tvåa {second}, trea {third}      | Podium: first {first}, second {second}, third {third}    |

## States

- **Celebration:** the podium blocks rise (300 ms each, 1st last) and the wreath ornament fades in;
  a short original jingle if sound is on. Reduced motion: everything appears at once.
- **2 players:** podium shows 1 and 2 only. **Ties:** shared blocks with both avatars.
- **Non-host:** no Spela igen; `gameOver.waitingRematch` caption; when the host rematches,
  everyone moves to the lobby (06) automatically.
- **Share:** builds the image (or the emoji text as fallback) without revealing answers and opens
  the system share sheet. Failure → snackbar `error.unknown`.
- **Room idle 30 min → CLOSED:** → 19 `roomClosed` with "Till startsidan".
- **No upsell** here — no Pro badge promotion, no store link (FR-124).

## Accessibility

- On enter announce `gameOver.winner` (or `winnerYou`) once.
- The podium is one element read with `a11y.gameOver.podium`.
- The share image has alt text equal to the share text (without emoji).

## Tokens and components

`TopBar`, `Ornament(wreath)`, `Avatar 56/40`, podium blocks with `border.thick color.outline` and
`shadow.hard` (fills `color.accent` 1st, `color.secondary` 2nd, `color.primary` 3rd, labels in the
matching `on*` colour), leaderboard rows, `Button primary/secondary/tertiary`.
