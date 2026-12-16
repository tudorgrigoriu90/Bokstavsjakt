# 14 · Solo practice

- **Route:** `/solo` (setup → play → result); works offline
- **Requirements:** FR-074, OQ-12 (10 p per dictionary hit), NFR-ACC-5

## Wireframe

Setup:

```text
+----------------------------------------+
| ←  Öva själv                           |
|========================================|
|  Kategorier (6)               Ändra ›  |  <- dictionary-backed only
|  Stad · Land · Djur · Växt · …         |
|  Tid                                   |
|  (60 s)(90 s)(120 s)(180 s)            |
|  Bokstav                               |
|  [Slumpa | Välj själv]                 |
|  Rekord: 70 p                          |
|                                        |
|  +----------------------------------+  |
|  |             BÖRJA                |  |
|  +----------------------------------+  |
+----------------------------------------+
```

Play: the 08 layout (letter tile, timer, fields) with a "Klar" button instead of STOPP.

Result:

```text
+----------------------------------------+
| ←  Resultat                            |
|========================================|
|          K · 50 p  (rekord 70)         |
|  Stad    Kiruna      ✓ 10 p Känt ord   |
|  Djur    Katt        ✓ 10 p Känt ord   |
|  Växt    Kalla       – 0 p  inte i ordlistan |
|  Tips: ordlistan är inte komplett –    |
|  i rum med vänner bestämmer ni själva. |
|  +---------------+ +----------------+  |
|  |  IGEN         | |  KLAR          |  |
|  +---------------+ +----------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                   | sv                                                                       | en                                                                     |
| --------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `solo.title`          | Öva själv                                                                | Practise solo                                                          |
| `solo.categories`     | Kategorier ({count})                                                     | Categories ({count})                                                   |
| `solo.time`           | Tid                                                                      | Time                                                                   |
| `solo.letter`         | Bokstav                                                                  | Letter                                                                 |
| `solo.letter.random`  | Slumpa                                                                   | Random                                                                 |
| `solo.letter.pick`    | Välj själv                                                               | Pick one                                                               |
| `solo.best`           | Rekord: {points} p                                                       | Best: {points} pts                                                     |
| `solo.start`          | Börja                                                                    | Start                                                                  |
| `solo.finish`         | Klar                                                                     | Done                                                                   |
| `solo.resultTitle`    | Resultat                                                                 | Result                                                                 |
| `solo.summary`        | {letter} · {points} p (rekord {best})                                    | {letter} · {points} pts (best {best})                                  |
| `solo.newBest`        | Nytt rekord!                                                             | New best!                                                              |
| `solo.notInList`      | inte i ordlistan                                                         | not in the word list                                                   |
| `solo.tip`            | Tips: ordlistan är inte komplett – i rum med vänner bestämmer ni själva. | Tip: the word list isn't complete – in rooms with friends, you decide. |
| `solo.again`          | Igen                                                                     | Again                                                                  |
| `solo.onlyDictionary` | Här finns bara kategorier med ordlista.                                  | Only categories with a word list are available.                        |

## Example words for a miss (BJ-485)

Under every category the player left empty or got wrong (solo, against bots, pass-and-play, the
daily challenge and my own detail in a room's round results): "Du kunde ha skrivit:" and up to
three words from the country's word list that start with the letter (the shortest of three letters
or more). Each word is a link to a Google search for the word plus the country's language
("Zarzăr română"), SafeSearch on, opened in the system browser (OQ-252). The links sit outside the
row's single screen-reader element so each one can be reached.

## States

- **Offline:** everything works (bundled dictionaries, CNT-2); no network calls.
- **Not in list:** neutral "–" icon and text, not red (it may be a valid word; never mock).
- **New best:** `solo.newBest` with a leaf ornament; reduced motion: no confetti-like movement.
- **Category picker:** reuses 04 filtered to dictionary-backed categories (`solo.onlyDictionary`
  caption); no custom/saved tabs.

## Accessibility

- Result rows read "Växt, Kalla, inte i ordlistan, 0 poäng".
- "Nytt rekord!" is announced politely.

## Tokens and components

`TopBar`, `Chip`, `SegmentedControl`, the 08 answering components, rows with `Badge known`,
`Button primary/secondary`.
