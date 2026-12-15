# 06 · Lobby ("Rummet")

- **Route:** `/room/[id]` while `state = LOBBY`
- **Requirements:** FR-022, FR-023, FR-024, FR-025, FR-028, FR-080–FR-082, FR-092, NFR-PERF-3
- **API:** `get_room_snapshot`, `heartbeat`, `start_game`, `kick_player`, `transfer_host`,
  `close_room`, `leave_room`, `send_chat`; realtime `state_changed`, `player_joined/left`, `chat`

## Wireframe

```text
+----------------------------------------+
| ←  Rummet                          ⋮   |  <- ⋮: Inställningar (host), Stäng rummet
|========================================|     (host), Lämna rummet
|  +----------------------------------+  |
|  |  KX7P2M            [QR] [Dela]   |  |  <- Card: code in h1 Rubik, QR toggle,
|  |  Dela koden eller länken         |  |     share sheet with the https link
|  +----------------------------------+  |
|  5 omg · 8 kat · 90 s · Snabbfraser ›  |  <- settings summary; host → 03 edit
|  Spelare 4/10                          |
|  (Av) Alex  👑 Värd   Pro              |  <- rows 56dp, virtualised list
|  (Av) Sam                         ⋮    |  <- host sees ⋮: Ta bort, Gör till värd
|  (Av) Robin             Frånkopplad    |
|  (Av) Kim (du)                         |
|  …                                     |
|----------------------------------------|
|  💬 Snyggt!  · Sam                     |  <- last 3 chat lines (if chat ≠ Av)
|  [Snabbfraser ▾]  [Skriv…           ]  |  <- phrase picker / text field (Fritext)
|  +----------------------------------+  |
|  |             STARTA               |  |  <- host only, enabled at ≥ 2 players
|  +----------------------------------+  |
+----------------------------------------+
```

Non-host bottom zone: `Väntar på att Alex startar…` (caption, centred) instead of the button.

QR expanded (tap [QR]):

```text
+----------------------------------------+
|  +----------------------------------+  |
|  |          ▓▓ ▓▓▓ ▓ ▓▓             |  |  <- 240dp QR on white, quiet zone
|  |          ▓ ▓▓ ▓▓▓ ▓              |  |
|  |          KX7P2M                  |  |
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                        | sv                                                     | en                                                     |
| -------------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| `lobby.title`              | Rummet                                                 | Room                                                   |
| `lobby.shareHint`          | Dela koden eller länken                                | Share the code or the link                             |
| `lobby.share`              | Dela                                                   | Share                                                  |
| `lobby.shareMessage`       | Spela Kubi med mig! Kod {code}: {url}                  | Play Kubi with me! Code {code}: {url}                  |
| `lobby.qr`                 | QR-kod                                                 | QR code                                                |
| `lobby.summary`            | {rounds} omg · {categories} kat · {seconds} s · {chat} | {rounds} rds · {categories} cat · {seconds} s · {chat} |
| `lobby.players`            | Spelare {count}/{max}                                  | Players {count}/{max}                                  |
| `lobby.host`               | Värd                                                   | Host                                                   |
| `lobby.you`                | (du)                                                   | (you)                                                  |
| `lobby.disconnected`       | Frånkopplad                                            | Disconnected                                           |
| `lobby.start`              | Starta                                                 | Start                                                  |
| `lobby.needTwo`            | Ni behöver vara minst 2 för att starta.                | You need at least 2 players to start.                  |
| `lobby.waitingForHost`     | Väntar på att {name} startar…                          | Waiting for {name} to start…                           |
| `lobby.menu.settings`      | Inställningar                                          | Settings                                               |
| `lobby.menu.close`         | Stäng rummet                                           | Close room                                             |
| `lobby.menu.leave`         | Lämna rummet                                           | Leave room                                             |
| `lobby.player.kick`        | Ta bort från rummet                                    | Remove from room                                       |
| `lobby.player.kickBan`     | Ta bort i 10 minuter                                   | Remove for 10 minutes                                  |
| `lobby.player.makeHost`    | Gör till värd                                          | Make host                                              |
| `lobby.player.report`      | Rapportera                                             | Report                                                 |
| `lobby.player.mute`        | Tysta                                                  | Mute                                                   |
| `lobby.player.block`       | Blockera                                               | Block                                                  |
| `lobby.confirmClose`       | Stänga rummet för alla?                                | Close the room for everyone?                           |
| `lobby.confirmLeave`       | Lämna rummet?                                          | Leave the room?                                        |
| `lobby.hostChanged`        | {name} är ny värd.                                     | {name} is the new host.                                |
| `lobby.joined`             | {name} gick med                                        | {name} joined                                          |
| `lobby.left`               | {name} lämnade                                         | {name} left                                            |
| `lobby.chatDowngraded`     | Chatten är nu Snabbfraser.                             | Chat is now quick phrases.                             |
| `chat.placeholder`         | Skriv…                                                 | Write…                                                 |
| `chat.phrases`             | Snabbfraser                                            | Quick phrases                                          |
| `chat.send`                | Skicka                                                 | Send                                                   |
| `chat.phrase.nice`         | Snyggt!                                                | Nice!                                                  |
| `chat.phrase.doesNotCount` | Det där räknas inte 😅                                 | That doesn't count 😅                                  |
| `chat.phrase.oneMore`      | En runda till?                                         | One more round?                                        |
| `chat.phrase.goodLuck`     | Lycka till!                                            | Good luck!                                             |
| `chat.phrase.hello`        | Hej allihop!                                           | Hi everyone!                                           |

(The full list of ≥ 20 quick phrases is content data, `packages/content`, FR-081.)

## States

- **Loading:** skeleton card + 3 skeleton rows while the snapshot loads.
- **Alone:** "Bjud in dina vänner!" (`lobby.alone`) with an ornament leaf and the share button
  promoted; Starta disabled with `lobby.needTwo`. Below it (BJ-480) `lobby.aloneSolo` and a
  secondary button `lobby.practice` that opens solo practice; the room stays open behind it.
- **Big room (≥ 20):** compact rows 48 dp with 32 dp avatars, sticky count header; chat preview
  collapses to 1 line.
- **Room full (free host at 6):** host sees an inline note "Rummet är fullt (6). Med Pro: upp
  till 50." (`upsell.roomFull`) with "Läs mer" → 15. Lobby is not an in-game screen.
- **Reconnecting:** a banner "Ansluter…" under the TopBar; list stays visible (NFR-REL-2).
- **Host migrated:** snackbar `lobby.hostChanged`; buttons switch instantly.
- **Kicked / room closed:** → 19 states. **Muted player's chat** is hidden for you.
- **Chat Av:** the chat block is not rendered. **Under-13 joined a Fritext room:** snackbar
  `lobby.chatDowngraded` (OQ-15).

## Accessibility

- Player row label: "{nickname}, värd, Pro, ansluten" — status always in words.
- Join/leave events are announced politely (batched: "3 spelare gick med").
- Starta: when disabled, `accessibilityHint` reads `lobby.needTwo`.
- The QR image label: "QR-kod för rum {code}".

## Tokens and components

`TopBar`, `Card` (code), `Avatar 40` with status, `Badge host/pro`, virtualised list rows 56 dp,
`Button primary`, chat row with `Chip` phrase picker, `Sheet` for player actions, `Dialog` for
confirmations (`Button danger` for "Stäng rummet").
