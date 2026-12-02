# 03 · Create room (settings)

- **Route:** `/room/create` (also reused as `/room/[id]/settings` for the host in the lobby)
- **Requirements:** FR-020, FR-021, FR-028, FR-080, FR-061, FR-124, §6.1–6.7
- **API:** `create_room { settings, password? }` / `update_room_settings` (docs/API.md)

## Wireframe

```text
+----------------------------------------+
| ←  Skapa rum                           |  <- TopBar
|========================================|
|  Kategorier (8)              Ändra ›   |  <- row → 04 picker
|  Stad · Land · Djur · Växt · Förnamn…  |  <- caption, 2 lines max
|----------------------------------------|
|  Antal omgångar        [ − ]  5  [ + ] |  <- Stepper 1–20
|  Max spelare           [ − ] 10  [ + ] |  <- Stepper 2–10 (2–50 Pro)
|  Med Pro: upp till 50.    Läs mer ›    |  <- upsell note, only at 10 w/o Pro
|----------------------------------------|
|  Tid per omgång                        |
|  (Snabb 60)(Normal 90)(Lugn 120)(180)  |  <- Chips, single select
|  När får man trycka STOPP?             |
|  [Alla fält ifyllda|Halva|Bara tid]    |  <- SegmentedControl
|  Granskningstid                        |
|  (10 s)(20 s)(30 s)(Värden går vidare) |
|----------------------------------------|
|  Bokstäver (25)              Ändra ›   |  <- opens letter sheet
|  Chatt   [Av | Snabbfraser | Fritext]  |
|  Ensam kvar ger 15 p            [  o]  |  <- Toggle rows 56dp
|  Värden kan godkänna svar       [  o]  |
|  Sena spelare börjar på   [0 p|Lägst]  |
|  Lösenord                       [  o]  |
|  +----------------------------------+  |  <- appears when toggle on
|  | ••••••                      👁   |  |
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |            SKAPA RUM             |  |  <- Button primary, sticky bottom
|  +----------------------------------+  |
+----------------------------------------+
```

Letter sheet (from "Bokstäver"):

```text
+----------------------------------------+
|  Bokstäver i potten                    |
|  (A)(B)(C)(D)(E)(F)(G)(H)(I)(J)        |  <- Chips 48dp, selected = blue + ✓
|  (K)(L)(M)(N)(O)(P) Q (R)(S)(T)        |     Q W X Z off by default
|  (U)(V) W  X (Y) Z (Å)(Ä)(Ö)           |
|  Återställ standard                    |
|  +----------------------------------+  |
|  |               KLAR               |  |
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                              | sv                                          | en                                           |
| -------------------------------- | ------------------------------------------- | -------------------------------------------- |
| `createRoom.title`               | Skapa rum                                   | Create room                                  |
| `createRoom.settingsTitle`       | Rummets inställningar                       | Room settings                                |
| `createRoom.categories`          | Kategorier ({count})                        | Categories ({count})                         |
| `createRoom.change`              | Ändra                                       | Change                                       |
| `createRoom.rounds`              | Antal omgångar                              | Rounds                                       |
| `createRoom.maxPlayers`          | Max spelare                                 | Max players                                  |
| `upsell.maxPlayers`              | Med Pro: upp till 50.                       | With Pro: up to 50.                          |
| `upsell.readMore`                | Läs mer                                     | Read more                                    |
| `createRoom.time`                | Tid per omgång                              | Time per round                               |
| `createRoom.time.snabb`          | Snabb 60 s                                  | Quick 60 s                                   |
| `createRoom.time.normal`         | Normal 90 s                                 | Normal 90 s                                  |
| `createRoom.time.lugn`           | Lugn 120 s                                  | Relaxed 120 s                                |
| `createRoom.time.mycketLugn`     | Mycket lugn 180 s                           | Very relaxed 180 s                           |
| `createRoom.stopRule`            | När får man trycka STOPP?                   | When can you press STOP?                     |
| `createRoom.stopRule.allFilled`  | Alla fält ifyllda                           | All fields filled                            |
| `createRoom.stopRule.halfFilled` | Halva fälten                                | Half the fields                              |
| `createRoom.stopRule.timeOnly`   | Endast tid                                  | Time only                                    |
| `createRoom.reviewTimer`         | Granskningstid                              | Review time                                  |
| `createRoom.reviewTimer.host`    | Värden går vidare                           | Host moves on                                |
| `createRoom.letters`             | Bokstäver ({count})                         | Letters ({count})                            |
| `createRoom.letters.title`       | Bokstäver i potten                          | Letters in the pot                           |
| `createRoom.letters.reset`       | Återställ standard                          | Reset to default                             |
| `createRoom.letters.min`         | Välj minst en bokstav.                      | Pick at least one letter.                    |
| `createRoom.chat`                | Chatt                                       | Chat                                         |
| `createRoom.chat.off`            | Av                                          | Off                                          |
| `createRoom.chat.phrases`        | Snabbfraser                                 | Quick phrases                                |
| `createRoom.chat.free`           | Fritext                                     | Free text                                    |
| `createRoom.chat.freeHint`       | Bara om alla i rummet är 13 år eller äldre. | Only if everyone in the room is 13 or older. |
| `createRoom.soleSurvivor`        | Ensam kvar ger 15 p                         | Sole survivor scores 15                      |
| `createRoom.hostOverride`        | Värden kan godkänna svar                    | Host can approve answers                     |
| `createRoom.lateJoin`            | Sena spelare börjar på                      | Late joiners start at                        |
| `createRoom.lateJoin.zero`       | 0 p                                         | 0 pts                                        |
| `createRoom.lateJoin.lowest`     | Lägst poäng                                 | Lowest score                                 |
| `createRoom.password`            | Lösenord                                    | Password                                     |
| `createRoom.passwordHelp`        | 4–12 tecken. Dela det med dina vänner.      | 4–12 characters. Share it with your friends. |
| `createRoom.submit`              | Skapa rum                                   | Create room                                  |
| `createRoom.saveSettings`        | Spara inställningar                         | Save settings                                |

## States

- **Defaults:** 8 classic categories, 5 rounds, 10 players, Normal, Alla fält ifyllda, 20 s,
  all letters but Q W X Z, Snabbfraser, toggles off (docs/API.md `RoomSettings`).
- **Pro host:** max-players stepper goes to 50; the upsell note is never shown.
- **Free host at 10:** "+" is disabled and `upsell.maxPlayers` + "Läs mer" (→ 15) appear. This is
  the only upsell on the screen.
- **Under-13 profile:** the Fritext segment is disabled with `createRoom.chat.freeHint`.
- **Submitting:** button loading; on success → Lobby (06). Errors under the related control
  (`error.invalid_settings`, `error.custom_category_limit`, `error.profanity`,
  `error.pro_required`) or as a snackbar (`error.rate_limited`, `error.banned` → 19).
- **Edit mode (lobby):** title `createRoom.settingsTitle`, button `createRoom.saveSettings`.

## Accessibility

- Steppers: `accessibilityRole="adjustable"` with increment/decrement actions; label
  "Antal omgångar, 5".
- Chips and segments: `radio` role inside a labelled group.
- The letter sheet announces "{count} bokstäver valda".
- The password field has a show/hide button labelled "Visa lösenord" / "Dölj lösenord".

## Tokens and components

`TopBar`, list rows with `space.4` padding and `border.thin` dividers, `Stepper`, `Chip`,
`SegmentedControl`, `Toggle row`, `TextField` (secure), `Sheet`, sticky `Button primary`.
