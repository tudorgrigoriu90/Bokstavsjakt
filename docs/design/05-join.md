# 05 · Join (code / QR / password)

- **Route:** `/join` and deep link `/r/[code]` (`bokstavsjakt://r/<CODE>`, `https://<domain>/r/<CODE>`)
- **Requirements:** FR-011, FR-021, FR-022, NFR-SEC-4
- **API:** `join_room { code, password? }`

## Wireframe

```text
+----------------------------------------+
| ←  Gå med                              |
|========================================|
|                                        |
|  Rumskod                               |
|  +----+----+----+----+----+----+       |
|  | K  | X  | 7  | P  | 2  | _  |       |  <- 6 boxes, 48x56dp, auto-uppercase,
|  +----+----+----+----+----+----+       |     paste fills all, no 0 O 1 I L
|  Koden har 6 tecken.                   |
|                                        |
|  +----------------------------------+  |
|  |        📷  SKANNA QR-KOD          |  |  <- Button tertiary → camera
|  +----------------------------------+  |
|                                        |
|                                        |
|  +----------------------------------+  |
|  |              GÅ MED              |  |  <- primary; enabled at 6 valid chars
|  +----------------------------------+  |
+----------------------------------------+
```

Password sheet (after `password_required`):

```text
+----------------------------------------+
|  Rummet har ett lösenord               |
|  +----------------------------------+  |
|  | ••••                         👁  |  |
|  +----------------------------------+  |
|  ⚠ Fel lösenord. Försök igen.          |  <- after wrong_password
|  +----------------------------------+  |
|  |              GÅ MED              |  |
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                   | sv                                                    | en                                                   |
| --------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `join.title`          | Gå med                                                | Join                                                 |
| `join.code`           | Rumskod                                               | Room code                                            |
| `join.codeHelp`       | Koden har 6 tecken.                                   | The code has 6 characters.                           |
| `join.codeInvalid`    | Koden innehåller tecken som inte används.             | The code contains characters we don't use.           |
| `join.scan`           | Skanna QR-kod                                         | Scan QR code                                         |
| `join.scanHint`       | Rikta kameran mot QR-koden i värdens telefon.         | Point the camera at the QR code on the host's phone. |
| `join.cameraDenied`   | Kameran är avstängd för appen. Skriv koden i stället. | Camera access is off. Type the code instead.         |
| `join.submit`         | Gå med                                                | Join                                                 |
| `join.password.title` | Rummet har ett lösenord                               | The room has a password                              |
| `join.password.label` | Lösenord                                              | Password                                             |
| `join.joining`        | Går med i {code}…                                     | Joining {code}…                                      |
| `a11y.join.codeBox`   | Tecken {index} av 6                                   | Character {index} of 6                               |

## States

- **From a link:** the code is pre-filled and the join starts immediately (`join.joining`); if the
  user has no profile yet, onboarding (01) runs first and then returns here.
- **Invalid characters** (0 O 1 I L or non-letters): the box shakes once (reduced motion: no shake)
  and `join.codeInvalid` shows; the character is not entered.
- **Errors from `join_room`:** `room_not_found` and `wrong_password` inline; `room_full`,
  `room_closed`, `kicked`, `blocked`, `banned` → the matching 19 state; `rate_limited` snackbar.
  After 5 wrong passwords the server rate-limits: show `error.rate_limited`.
- **Camera:** permission asked only when "Skanna QR-kod" is tapped; denied → `join.cameraDenied`.
  QR content must match `/r/<CODE>`; anything else → "Det där är ingen rumskod" (`join.qrInvalid`).
- **Success:** → Lobby (06), or straight into the running game if the room is mid-game (late
  join, FR-026: "Du är med från nästa omgång", `join.lateJoin`).

## Accessibility

- The six boxes behave as **one** text input for screen readers (label "Rumskod", value read as
  separate characters "K X 7 P 2").
- Errors are announced assertively. The password field has a show/hide toggle.
- QR scanner: label "Kamera för QR-kod"; a visible "Skriv koden i stället" button for users who
  cannot aim the camera.

## Tokens and components

`TopBar`, segmented code input (6 × `TextField` look, `font.heading` 800 `fontSize.h1`),
`Button tertiary` with icon, `Button primary`, `Sheet`, inline error with ⚠ icon in
`color.dangerText`.
