# 10 · Validation (per category)

- **Route:** `/room/[id]` while `state = VALIDATING`
- **Requirements:** FR-040, FR-041, FR-042, FR-043 (v1.1), §6.6, NFR-ACC-2, NFR-PERF-3, FR-124
- **API:** `get_review`, `submit_reviews` (one per player per category), `host_override` (v1.1);
  realtime `review_progress`

## Wireframe

```text
+----------------------------------------+
|  +--+  Stad  3/8             0:14      |  <- compact TopBar: letter, category,
|  |Ö |                                  |     index, review time left
|  +--+                                  |
|  [==============---------]             |  <- review timer bar
|========================================|
|  Tryck på svar som inte räknas.        |  <- caption
|  +----------------------------------+  |
|  | (Av)(Av) Örebro  ×2  ✓ Känt ord  |  |  <- answer Card: avatars, text, badges
|  |                    [⚑ Rapportera]|  |     report toggle 48dp
|  +----------------------------------+  |
|  +----------------------------------+  |
|  | (Av) Ölstad                      |  |
|  |                [⚑ Rapporterad ✓] |  |  <- toggled: dangerBg card + icon + text
|  +----------------------------------+  |
|  +----------------------------------+  |
|  | (Av) Oslo        ✕ Fel bokstav   |  |  <- auto-invalid: struck through,
|  +----------------------------------+  |     not reportable
|  +----------------------------------+  |
|  | (Av) Örnsköldsvik  (ditt svar)   |  |  <- own answer: no report button
|  +----------------------------------+  |
|                                        |
|  5/8 klara                             |
|  +----------------------------------+  |
|  |               KLAR               |  |  <- primary; after tap → "Väntar… (5/8)"
|  +----------------------------------+  |
+----------------------------------------+
```

Outcome flash (FR-042, ~1.5 s between categories):

```text
+----------------------------------------+
|  Stad – resultat                       |
|  ✓ Örebro          Räknas · delat ×2   |
|  ✕ Ölstad          3 av 4 rapporterade |
|  ✕ Oslo            Fel bokstav         |
+----------------------------------------+
```

## Copy (sv)

| Key                           | sv                                    | en                                        |
| ----------------------------- | ------------------------------------- | ----------------------------------------- |
| `review.category`             | {name} {index}/{total}                | {name} {index}/{total}                    |
| `review.instructions`         | Tryck på svar som inte räknas.        | Tap answers that don't count.             |
| `review.report`               | Rapportera                            | Report                                    |
| `review.reported`             | Rapporterad                           | Reported                                  |
| `review.knownWord`            | ✓ Känt ord                            | ✓ Known word                              |
| `review.count`                | ×{count}                              | ×{count}                                  |
| `review.yours`                | (ditt svar)                           | (your answer)                             |
| `review.wrongLetter`          | Fel bokstav                           | Wrong letter                              |
| `review.masked`               | Dolt ord                              | Hidden word                               |
| `review.done`                 | Klar                                  | Done                                      |
| `review.doneCount`            | {count}/{total} klara                 | {count}/{total} done                      |
| `review.waiting`              | Väntar på de andra… ({count}/{total}) | Waiting for the others… ({count}/{total}) |
| `review.empty`                | Ingen svarade i den här kategorin.    | Nobody answered in this category.         |
| `review.hostMovesOn`          | Värden går vidare när alla är klara.  | The host moves on when everyone is done.  |
| `review.hostNext`             | Nästa kategori                        | Next category                             |
| `review.outcome.title`        | {name} – resultat                     | {name} – results                          |
| `review.outcome.valid`        | Räknas                                | Counts                                    |
| `review.outcome.invalid`      | Räknas inte                           | Doesn't count                             |
| `review.outcome.reports`      | {count} av {total} rapporterade       | {count} of {total} reported               |
| `review.outcome.hostApproved` | Värden godkände                       | Host approved                             |
| `review.override.valid`       | Godkänn                               | Approve                                   |
| `review.override.invalid`     | Underkänn                             | Reject                                    |
| `a11y.review.answer`          | {text}, av {names}{known}             | {text}, by {names}{known}                 |
| `a11y.review.reportToggle`    | Rapportera {text}                     | Report {text}                             |

## States

- **Loading** (`get_review`): 3 skeleton cards; the timer already runs from `reviewDeadlineAt`.
- **Empty category:** `review.empty` + auto-advance at the deadline; Klar still available.
- **Auto-invalid** (`wrong_letter`, `profanity`): text struck through + ✕ badge with words; masked
  profanity shows `****` and `review.masked`; no report toggle.
- **Grouped duplicates:** one card per group with stacked avatars (max 3, then "+N") and `×N`.
- **Reported (by me):** card `color.dangerBg`, toggle shows ⚑ + "Rapporterad" — never colour only.
- **After Klar:** toggles lock; button becomes `review.waiting`; counter updates from
  `review_progress`.
- **Host-advance mode** (`reviewTimer = 0`): no timer bar; the host sees `review.hostNext` after
  pressing Klar; others see `review.hostMovesOn`.
- **Host override (v1.1, setting on):** host sees a ⋮ on each card → Godkänn / Underkänn.
- **50 players:** cards become compact rows (48 dp), virtualised; groups make lists short.
- **Disconnected:** banner "Ansluter…"; reports are kept locally and sent on reconnect if the
  category is still open.

## Accessibility

- Each card is one focusable group: "Örebro, av Alex och Sam, känt ord"; the report toggle is a
  separate `switch` with label "Rapportera Örebro" and state on/off.
- The outcome flash is announced politely: "Stad: Örebro räknas, Ölstad räknas inte".
- The review timer announces only "5 sekunder kvar" once.

## Tokens and components

Compact `TopBar` with `LetterTile md`, `ProgressBar/Timer`, `Card` per answer group,
`Avatar 32` stack, `Badge known/count/invalid/reported/override`, report toggle
(`Chip`-style, `color.dangerBg`/`color.dangerText` when on), `Button primary`.
