# 11 · Round results

- **Route:** `/room/[id]` while `state = ROUND_RESULTS`
- **Requirements:** FR-050, FR-052, FR-081 (reactions), §6.7, FR-124 / OQ-25 (no upsell)
- **Data:** `RoomSnapshot.results` (server-computed; the client only displays)

## Wireframe

```text
+----------------------------------------+
|  +--+  Omgång 2 av 5 – resultat        |  <- compact TopBar
|  |Ö |                                  |
|  +--+                                  |
|========================================|
|  #  Spelare            Omg.   Totalt   |
|  1  (Av) Sam   ▲1      +55     95      |  <- rows 56dp, me highlighted with
|  2  (Av) Kim (du) ▼1   +40     90      |     surfaceAlt + thick outline
|  3  (Av) Alex   –      +35     70      |
|  4  (Av) Robin  ▲2     +30     55      |
|  …                                     |  <- virtualised; tap row → detail sheet
|----------------------------------------|
|  👏  😂  🔥  😮  🙈                      |  <- reactions (FR-081), 48dp each
|  💬 Snyggt! · Sam                      |  <- chat preview if chat ≠ Av
|  +----------------------------------+  |
|  |          NÄSTA OMGÅNG            |  |  <- host: advance (or auto after 10 s);
|  +----------------------------------+  |     others: "Nästa omgång om 8 s…"
+----------------------------------------+
```

Detail sheet (tap a row):

```text
+----------------------------------------+
|  Kim – omgång 2                  +40 p |
|  Stad     Örebro          ✓ 5 p delat  |
|  Land     Österrike       ✓ 10 p       |
|  Djur     Älg             ✓ 10 p       |
|  Växt     –               0 p tomt     |
|  Förnamn  Olle            ✕ 0 p fel bokstav |
|  Yrke     Ölbryggare      ✕ 0 p rapporterad 3/4 |
+----------------------------------------+
```

## Copy (sv)

| Key                          | sv                                                                          | en                                                                        |
| ---------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `results.title`              | Omgång {number} av {total} – resultat                                       | Round {number} of {total} – results                                       |
| `results.col.rank`           | #                                                                           | #                                                                         |
| `results.col.player`         | Spelare                                                                     | Player                                                                    |
| `results.col.round`          | Omg.                                                                        | Rnd                                                                       |
| `results.col.total`          | Totalt                                                                      | Total                                                                     |
| `results.next`               | Nästa omgång                                                                | Next round                                                                |
| `results.nextIn`             | Nästa omgång om {seconds} s…                                                | Next round in {seconds} s…                                                |
| `results.lastRound`          | Till slutresultatet                                                         | To the final results                                                      |
| `results.detail.title`       | {name} – omgång {number}                                                    | {name} – round {number}                                                   |
| `results.reason.unique`      | unikt                                                                       | unique                                                                    |
| `results.reason.shared`      | delat                                                                       | shared                                                                    |
| `results.reason.sole`        | ensam kvar                                                                  | sole survivor                                                             |
| `results.reason.empty`       | tomt                                                                        | empty                                                                     |
| `results.reason.wrongLetter` | fel bokstav                                                                 | wrong letter                                                              |
| `results.reason.reported`    | rapporterad {count}/{total}                                                 | reported {count}/{total}                                                  |
| `results.reason.profanity`   | dolt ord                                                                    | hidden word                                                               |
| `results.reason.host`        | värdens beslut                                                              | host decision                                                             |
| `results.didNotSubmit`       | Inga svar kom fram den här omgången.                                        | No answers arrived this round.                                            |
| `a11y.results.row`           | Plats {rank}, {name}, {points} poäng denna omgång, {total} totalt, {change} | Place {rank}, {name}, {points} points this round, {total} total, {change} |
| `a11y.results.up`            | upp {count}                                                                 | up {count}                                                                |
| `a11y.results.down`          | ner {count}                                                                 | down {count}                                                              |
| `a11y.results.same`          | samma plats                                                                 | same place                                                                |
| `reactions.label`            | Reagera                                                                     | React                                                                     |

## States

- **Ties** share a rank ("1, 1, 3"); the rank arrow compares with `prevRank`.
- **Did not submit** (disconnected, FR-035): row shows +0 and a ⚠ "Inga svar" hint; their detail
  sheet shows `results.didNotSubmit`.
- **Last round:** button label `results.lastRound` → 12.
- **Advance:** the host's button calls `advance_room`; non-hosts see the countdown text, and any
  client may call `advance_room` after the deadline (NFR-REL-4).
- **50 players:** virtualised list; the "du" row is pinned at the bottom of the list viewport when
  it is scrolled off screen.
- **Reduced motion:** rows appear without count-up animation of points.
- **No upsell** anywhere on this screen (OQ-25).

## Accessibility

- Each row is one element with `a11y.results.row`; arrows ▲▼ are never read as symbols.
- Valid/invalid in the detail sheet: icon ✓/✕ + text reason (not colour only, NFR-ACC-2).
- Reaction buttons have labels ("Applåd", "Skratt", "Eld", "Förvånad", "Apa som blundar").

## Tokens and components

Compact `TopBar` with `LetterTile sm`, list rows 56 dp with `Avatar 32`, `font.heading` 700 for
points, `color.success`/`color.dangerText` + icons in the detail `Sheet`, reaction buttons
(48 dp), `Button primary`.
