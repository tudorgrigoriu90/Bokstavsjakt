# 09 · STOPP / grace overlay

- **Route:** overlay on `/room/[id]` from `stop_pressed` until COLLECTING ends
- **Requirements:** FR-033, FR-034, §6.3 (3 s grace), NFR-PERF-1, FR-124

## Wireframe

```text
+----------------------------------------+
|  +--+  Omgång 2/5                      |
|  |Ö |                                  |  <- answering screen stays visible,
|  +--+                                  |     dimmed by scrim (72 %) at the top
|########################################|
|########################################|
|  +----------------------------------+  |
|  |                                  |  |
|  |            STOPP!                |  |  <- Card, display-size word, primary
|  |     Alex tryckte STOPP!          |  |
|  |                                  |  |
|  |              ( 3 )               |  |  <- grace countdown ring 3 → 2 → 1
|  |   Skriv klart – svaren skickas.  |  |
|  +----------------------------------+  |
|  +----------------------------------+  |
|  | Älg                              |  |  <- the focused field stays editable,
|  +----------------------------------+  |     docked above the keyboard
+----------------------------------------+
```

After grace (COLLECTING → VALIDATING):

```text
+----------------------------------------+
|  +----------------------------------+  |
|  |        ✓ Svaren är skickade      |  |
|  |      Väntar på alla… (7/9)       |  |  <- count only, no names
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key               | sv                                    | en                                        |
| ----------------- | ------------------------------------- | ----------------------------------------- |
| `stop.title`      | STOPP!                                | STOP!                                     |
| `stop.byPlayer`   | {name} tryckte STOPP!                 | {name} pressed STOP!                      |
| `stop.byYou`      | Du tryckte STOPP!                     | You pressed STOP!                         |
| `stop.timeUp`     | Tiden är ute!                         | Time's up!                                |
| `stop.grace`      | Skriv klart – svaren skickas.         | Finish typing – answers are being sent.   |
| `stop.sent`       | Svaren är skickade                    | Answers sent                              |
| `stop.waiting`    | Väntar på alla… ({count}/{total})     | Waiting for everyone… ({count}/{total})   |
| `stop.sendFailed` | Svaren kom inte fram. Försöker igen…  | Answers didn't arrive. Retrying…          |
| `stop.tooLate`    | Tiden tog slut innan svaren kom fram. | Time ran out before your answers arrived. |

## States

- **By another player:** `stop.byPlayer`; **by you:** `stop.byYou` (your answers are sent at once);
  **timeout:** `stop.timeUp` (userId null).
- **Grace countdown** uses `graceUntil` from the server minus the clock offset; at 0 the client
  submits (if not already) and the field becomes read-only.
- **Sending:** spinner in the card; failure → `stop.sendFailed` and retry with the same
  idempotency key until acknowledged or the round closes; a final `too_late` →
  `stop.tooLate` (player scores 0 this round, FR-035).
- **Waiting:** count of submitted players only when the server sends it; otherwise just
  "Väntar på alla…".
- **Reduced motion:** the word "STOPP!" appears without the stamp-in scale animation; the ring
  counts down by numbers only.
- Haptic: one strong pulse when the overlay appears (if haptics on). Sound: original short stamp.

## Accessibility

- The overlay announces assertively: "STOPP! Alex tryckte STOPP. 3 sekunder kvar."
- Countdown numbers are not announced individually; "Svaren är skickade" is announced politely.
- Focus stays in the editable field during grace.

## Tokens and components

`color.scrim` 72 %, `Card` with `shadow.hard`, `fontSize.display` "STOPP!" in `color.primary`
(`font.heading` 800), countdown ring in `color.accent` with `color.outline`, `TextField`.
