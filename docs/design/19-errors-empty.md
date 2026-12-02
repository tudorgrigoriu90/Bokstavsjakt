# 19 · Error and empty states

- **Requirements:** §9.3 item 19, NFR-REL-2, NFR-REL-6, FR-024, FR-027, FR-124, §9.1 (never mock)
- One full-screen template (`StateScreen`) plus inline banners. Each state: ornament (optional),
  title, one-sentence body, one primary action in the bottom zone, optional secondary.

## Wireframe

Template:

```text
+----------------------------------------+
| ←                                      |  <- TopBar (no title) when back makes sense
|========================================|
|                                        |
|        (ornament or icon, 96dp)        |
|                                        |
|            Rummet är fullt             |  <- h1
|     Alla 10 platser är upptagna.       |  <- body, centred, max 2 lines
|     Med Pro: upp till 50.              |  <- optional upsell note (room full only)
|                                        |
|  +----------------------------------+  |
|  |         TILL STARTSIDAN          |  |  <- primary
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |            FÖRSÖK IGEN           |  |  <- tertiary (optional)
|  +----------------------------------+  |
+----------------------------------------+
```

Inline banner (reconnecting / offline during a game):

```text
+----------------------------------------+
|========================================|
| ⟳ Ansluter…  Dina svar är sparade.      |  <- 40dp banner under the TopBar,
|----------------------------------------|     color.accent fill, polite live region
```

## Copy (sv)

| Key                          | sv                                                                                                                                | en                                                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `state.offline.title`        | Ingen anslutning                                                                                                                  | No connection                                                                                                                           |
| `state.offline.body`         | Kontrollera wifi eller mobildata. Du kan öva själv under tiden.                                                                   | Check wifi or mobile data. You can practise solo meanwhile.                                                                             |
| `state.offline.solo`         | Öva själv                                                                                                                         | Practise solo                                                                                                                           |
| `state.reconnecting`         | Ansluter… Dina svar är sparade.                                                                                                   | Reconnecting… Your answers are saved.                                                                                                   |
| `state.roomFull.title`       | Rummet är fullt                                                                                                                   | The room is full                                                                                                                        |
| `state.roomFull.body`        | Alla {max} platser är upptagna.                                                                                                   | All {max} places are taken.                                                                                                             |
| `upsell.roomFull`            | Med Pro: upp till 50.                                                                                                             | With Pro: up to 50.                                                                                                                     |
| `state.roomClosed.title`     | Rummet är stängt                                                                                                                  | The room is closed                                                                                                                      |
| `state.roomClosed.body`      | Värden har stängt rummet, eller så har det varit tomt ett tag.                                                                    | The host closed the room, or it was empty for a while.                                                                                  |
| `state.roomNotFound.title`   | Inget rum med den koden                                                                                                           | No room with that code                                                                                                                  |
| `state.roomNotFound.body`    | Kolla koden med den som bjöd in dig.                                                                                              | Check the code with whoever invited you.                                                                                                |
| `state.wrongPassword.title`  | Fel lösenord                                                                                                                      | Wrong password                                                                                                                          |
| `state.wrongPassword.body`   | Fråga värden efter lösenordet och försök igen.                                                                                    | Ask the host for the password and try again.                                                                                            |
| `state.kicked.title`         | Du har tagits bort från rummet                                                                                                    | You were removed from the room                                                                                                          |
| `state.kicked.body`          | Du kan gå med igen om en stund.                                                                                                   | You can join again in a while.                                                                                                          |
| `state.kickedBan.body`       | Du kan gå med igen om {minutes} minuter.                                                                                          | You can join again in {minutes} minutes.                                                                                                |
| `state.blocked.title`        | Du kan inte gå med i det här rummet                                                                                               | You can't join this room                                                                                                                |
| `state.blocked.body`         | Prova ett annat rum eller skapa ett eget.                                                                                         | Try another room or create your own.                                                                                                    |
| `state.banned.title`         | Ditt konto är avstängt                                                                                                            | Your account is suspended                                                                                                               |
| `state.banned.body`          | Du kan inte skapa eller gå med i rum till {until}. Dagens utmaning och Öva själv fungerar. Tror du att det är fel? Mejla {email}. | You can't create or join rooms until {until}. The daily challenge and solo practice still work. Think this is a mistake? Email {email}. |
| `state.versionTooOld.title`  | Dags att uppdatera                                                                                                                | Time to update                                                                                                                          |
| `state.versionTooOld.body`   | Den här versionen fungerar inte längre med spelet. Uppdatera för att spela vidare.                                                | This version no longer works with the game. Update to keep playing.                                                                     |
| `state.versionTooOld.action` | Uppdatera i Google Play                                                                                                           | Update in Google Play                                                                                                                   |
| `state.unknown.title`        | Något gick fel                                                                                                                    | Something went wrong                                                                                                                    |
| `state.unknown.body`         | Det är inte ditt fel. Försök igen om en stund.                                                                                    | It's not your fault. Try again in a moment.                                                                                             |
| `state.home`                 | Till startsidan                                                                                                                   | To the home screen                                                                                                                      |
| `state.retry`                | Försök igen                                                                                                                       | Try again                                                                                                                               |
| `state.createOwn`            | Skapa eget rum                                                                                                                    | Create your own room                                                                                                                    |

Empty states used elsewhere (defined in their screen files): lobby alone (06), saved sets (04),
daily friends (13), blocked list (17), profile without games (16), review category with no
answers (10).

## States

| State           | Trigger                                             | Primary action               | Secondary                          |
| --------------- | --------------------------------------------------- | ---------------------------- | ---------------------------------- |
| `offline`       | No network on a screen that needs it                | `state.retry`                | `state.offline.solo`               |
| reconnecting    | Realtime dropped in a room (banner, not a screen)   | – (auto, backoff)            | –                                  |
| `roomFull`      | `room_full`                                         | `state.home`                 | `upsell.roomFull` note + "Läs mer" |
| `roomClosed`    | `room_closed`, CLOSED state                         | `state.home`                 | `state.createOwn`                  |
| `roomNotFound`  | `room_not_found` from a link                        | `state.home`                 | –                                  |
| `wrongPassword` | repeated `wrong_password` from a link               | `state.retry`                | `state.home`                       |
| `kicked`        | `kicked` / `player_left` reason `kicked` for me     | `state.home`                 | –                                  |
| `blocked`       | `blocked`                                           | `state.home`                 | `state.createOwn`                  |
| `banned`        | `banned`                                            | `state.home`                 | mailto support                     |
| `versionTooOld` | `update_required` / `get_app_config.updateRequired` | `state.versionTooOld.action` | –                                  |
| `unknown`       | any unmapped error                                  | `state.retry`                | `state.home`                       |

- **Room full and Pro:** the upsell note appears only if the **host** is not Pro and the room is at
  the free limit of 10; it is a calm fact, never a button (FR-124). If the joiner is the one
  who would buy, "Läs mer" → 15.
- `versionTooOld` blocks the whole app (no back button). The soft "update recommended" is the
  Home banner (02).
- **Never blame or mock:** `kicked` and `banned` copy is neutral.

## Accessibility

- The title is announced on appear (assertive for errors that end a game, polite otherwise).
- The ornament/icon is decorative; buttons have the visible labels.
- Banners are polite live regions and do not steal focus.

## Tokens and components

`StateScreen` template (`TopBar`, ornament 96 dp, `fontSize.h1`, `fontSize.body`
`color.textMuted`, `Button primary` + `Button tertiary`), banner (`color.accent` /
`color.onAccent`, ⟳ icon).
