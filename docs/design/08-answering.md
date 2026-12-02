# 08 · Answering

- **Route:** `/room/[id]` while `state = ANSWERING`
- **Requirements:** FR-030–FR-033, FR-035, §6.3–6.4, NFR-REL-1, NFR-PERF-3, NFR-COMP-3, FR-124
- **API:** `press_stop`, `submit_answers` (once, at round end; drafts persisted locally on every
  change)

## Wireframe

```text
+----------------------------------------+
|  +--+  Omgång 2/5        1:12      ⋮   |  <- compact TopBar: LetterTile md, round,
|  |Ö |                                  |     time left (text), ⋮ = Lämna
|  +--+                                  |
|  [=================-------]            |  <- timer bar 12dp (wheat → red last 10 s)
|========================================|
|  Stad                                  |
|  +----------------------------------+  |
|  | Örebro                         ✓ |  |  <- TextField, active = primary border
|  +----------------------------------+  |
|  Land                                  |
|  +----------------------------------+  |
|  | Österrike                        |  |
|  +----------------------------------+  |
|  Djur                                  |
|  +----------------------------------+  |
|  | Älg                              |  |
|  +----------------------------------+  |
|  ⚠ Börjar inte på Ö                    |  <- soft warning, not blocking
|  Växt  …                               |  <- list scrolls; focused field kept
|                                        |     above the keyboard
|  6/8 ifyllda                           |
|  +----------------------------------+  |
|  |              STOPP!              |  |  <- Button primary, sticky above the
|  +----------------------------------+  |     keyboard
+----------------------------------------+
```

## Copy (sv)

| Key                       | sv                                                | en                                                    |
| ------------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| `answering.round`         | Omgång {number}/{total}                           | Round {number}/{total}                                |
| `answering.timeLeft`      | {time}                                            | {time}                                                |
| `answering.filled`        | {count}/{total} ifyllda                           | {count}/{total} filled                                |
| `answering.stop`          | STOPP!                                            | STOP!                                                 |
| `answering.stopNeedAll`   | Fyll i alla fält för att trycka STOPP.            | Fill in all fields to press STOP.                     |
| `answering.stopNeedHalf`  | Fyll i minst {count} fält för att trycka STOPP.   | Fill in at least {count} fields to press STOP.        |
| `answering.timeOnly`      | Omgången slutar när tiden är ute.                 | The round ends when time runs out.                    |
| `answering.wrongLetter`   | Börjar inte på {letter}                           | Doesn't start with {letter}                           |
| `answering.tooLong`       | Max 40 tecken                                     | Max 40 characters                                     |
| `answering.next`          | Nästa                                             | Next                                                  |
| `answering.leave`         | Lämna rummet                                      | Leave room                                            |
| `answering.leaveConfirm`  | Lämna mitt i omgången? Dina svar räknas inte.     | Leave mid-round? Your answers won't count.            |
| `answering.offline`       | Ingen anslutning – dina svar sparas på telefonen. | No connection – your answers are saved on your phone. |
| `a11y.answering.field`    | {category}, svar {index} av {total}               | {category}, answer {index} of {total}                 |
| `a11y.answering.timeLeft` | {seconds} sekunder kvar                           | {seconds} seconds left                                |

## States

- **Typing:** keyboard return = "Nästa" moves to the next field; on the last field it closes the
  keyboard. Every change is persisted locally (FR-032). Max 40 chars (input stops, counter shows
  at 35+).
- **Wrong first letter** (after normalisation, Å ≠ A, Ö ≠ O): `answering.wrongLetter` under the
  field with ⚠ icon, field border `color.dangerText`; still allowed (soft warning).
- **STOPP rule:** `all_filled` / `half_filled` → button disabled until met, with the matching hint
  text above it; `time_only` → no button, `answering.timeOnly` caption in its place.
- **Last 10 s:** timer bar turns `color.timerLow`, seconds shown in bold; one gentle haptic at 10 s
  (if haptics on). No sound spam.
- **Offline:** banner `answering.offline`; typing continues; submission retries with the same
  idempotency key when back (NFR-REL-1).
- **App restarted mid-round:** drafts are restored into the fields (PRD §18 scenario).
- **Someone else pressed STOPP / time out:** overlay 09 appears on top; fields stay editable during
  the 3 s grace.
- **Large font (200 %):** labels wrap above fields; the STOPP button keeps 56 dp min height and
  grows; the timer remains in text form.
- **Nothing else on screen:** no chat, no ornaments, no upsell, no player list (focus).

## Accessibility

- Each field: label "{category}, svar 3 av 8"; wrong-letter warning is linked as the field's
  error and announced politely.
- The timer is not a live region (too chatty); TalkBack users hear "30 sekunder kvar" and
  "10 sekunder kvar" once each (polite).
- STOPP disabled state reads its hint.

## Tokens and components

Compact `TopBar` with `LetterTile md`, `ProgressBar/Timer`, `TextField` list in a
`KeyboardAvoidingView`, `Button primary` (STOPP) sticky above the keyboard, `color.dangerText`
warnings with ⚠ icon.
