# 18 · Report / block dialogs

- **Entry points:** player row ⋮ in the lobby (06), game over (12) ⋮, chat message long-press,
  Settings → Blockerade spelare (17)
- **Requirements:** FR-091, FR-092, FR-093, LEG-3, NFR-SEC-5 (20 reports/day)
- **API:** `report_player { targetId, roomId?, reason, snapshot? }`, `set_block`

## Wireframe

Player action sheet:

```text
+----------------------------------------+
|  (Av) Sam                              |
|  +----------------------------------+  |
|  |  🔇 Tysta                        |  |  <- rows 56dp
|  +----------------------------------+  |
|  |  ⛔ Blockera                     |  |
|  +----------------------------------+  |
|  |  ⚑ Rapportera                    |  |
|  +----------------------------------+  |
|  Avbryt                                |
+----------------------------------------+
```

Report sheet:

```text
+----------------------------------------+
|  Rapportera Sam                        |
|  Vad är fel?                           |
|  ( ) Olämpligt smeknamn                |  <- radio rows 56dp
|  ( ) Chattmeddelande                   |
|  ( ) Svar                              |
|  ( ) Beteende                          |
|  ( ) Annat                             |
|  Vi skickar med det som syns just nu   |
|  (namn och senaste chatt) så vi kan    |
|  granska. Sam får inte veta vem du är. |
|  [x] Blockera Sam också                |
|  +----------------------------------+  |
|  |            SKICKA                |  |  <- primary, enabled after a reason
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                           | sv                                                                                                              | en                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `moderation.mute`             | Tysta                                                                                                           | Mute                                                                                                     |
| `moderation.unmute`           | Sluta tysta                                                                                                     | Unmute                                                                                                   |
| `moderation.block`            | Blockera                                                                                                        | Block                                                                                                    |
| `moderation.report`           | Rapportera                                                                                                      | Report                                                                                                   |
| `moderation.muteDone`         | {name} är tystad. Du ser inte deras chatt.                                                                      | {name} is muted. You won't see their chat.                                                               |
| `moderation.blockConfirm`     | Blockera {name}? De kan inte gå med i rum du är värd för, och du ser inte deras chatt.                          | Block {name}? They can't join rooms you host, and you won't see their chat.                              |
| `moderation.blockDone`        | {name} är blockerad.                                                                                            | {name} is blocked.                                                                                       |
| `moderation.report.title`     | Rapportera {name}                                                                                               | Report {name}                                                                                            |
| `moderation.report.question`  | Vad är fel?                                                                                                     | What's wrong?                                                                                            |
| `moderation.reason.nickname`  | Olämpligt smeknamn                                                                                              | Inappropriate nickname                                                                                   |
| `moderation.reason.chat`      | Chattmeddelande                                                                                                 | Chat message                                                                                             |
| `moderation.reason.answers`   | Svar                                                                                                            | Answers                                                                                                  |
| `moderation.reason.behaviour` | Beteende                                                                                                        | Behaviour                                                                                                |
| `moderation.reason.other`     | Annat                                                                                                           | Other                                                                                                    |
| `moderation.report.snapshot`  | Vi skickar med det som syns just nu (namn och senaste chatt) så vi kan granska. {name} får inte veta vem du är. | We include what's visible now (name and recent chat) so we can review it. {name} won't know who you are. |
| `moderation.report.alsoBlock` | Blockera {name} också                                                                                           | Block {name} too                                                                                         |
| `moderation.report.send`      | Skicka                                                                                                          | Send                                                                                                     |
| `moderation.report.thanks`    | Tack! Vi tittar på det.                                                                                         | Thanks! We'll look into it.                                                                              |
| `moderation.report.limit`     | Du har skickat många rapporter idag. Försök igen i morgon.                                                      | You've sent many reports today. Try again tomorrow.                                                      |
| `moderation.mutedGlobal`      | Din chatt är pausad i 24 timmar medan vi granskar rapporter.                                                    | Your chat is paused for 24 hours while we review reports.                                                |

## States

- **Self:** no action sheet for your own row.
- **Already muted/blocked:** the sheet shows the reverse action (Sluta tysta / Ta bort blockering).
- **Sending:** button loading; success → snackbar `moderation.report.thanks`; `rate_limited` →
  `moderation.report.limit`.
- **Snapshot:** built from on-screen data only (nickname, last 10 chat lines from that player in
  memory); chat is never stored otherwise (FR-083).
- **Auto-muted (FR-093):** the affected player sees `moderation.mutedGlobal` in the chat area
  instead of the input.
- **Block from a room you host:** the blocked player is removed at once (server).

## Accessibility

- Sheets trap focus and announce the title. Radios are in a labelled group "Vad är fel?".
- Emoji icons are decorative; labels are words.

## Tokens and components

`Sheet`, rows 56 dp, radio rows, checkbox, `Button primary`, `Dialog` for block confirmation,
`Snackbar`.
