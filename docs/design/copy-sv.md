# Copy and tone (sv first, en second)

PRD §9.1 ("Swedish warmth") and §9.4. The Director reviews all copy before release.

## Voice

- **Like a friend who knows the game:** warm, short, slightly playful. Never mocking, never
  sarcastic about a player's answer, never shaming a loss.
- **Du-form**, present tense, active voice. "Skapa ett rum", not "Ett rum kan skapas".
- **Short:** a button is 1–3 words, a heading ≤ 5 words, body text ≤ 2 short sentences.
- **Swedish words first:** "rum" (not "lobby"), "värd" (not "host"), "omgång" (not "runda" in
  headings; "runda" is fine in casual phrases such as "En runda till?"), "poäng", "kategori",
  "inställningar". Keep "STOPP" and "Pro" as product words.
- **Celebrate, don't nag (§9.1):** praise is specific ("Ensam om Örebro! +10"), failure is gentle
  ("Ojdå, det räknas inte").
- **No pressure tactics:** no countdown-to-buy, no "bara idag", no guilt ("Vill du verkligen
  missa…?"). Upsell is a calm fact: "Rummet är fullt (10). Med Pro: upp till 50."
- **No competitor names, no borrowed slogans** (§1.1).
- **Errors** say what happened and what to do, in that order: "Fel lösenord. Försök igen."
  Never show raw error codes; codes map to `error.<code>` keys.
- **Inclusive and age-appropriate** (13+): no alcohol jokes in default copy, no gendered
  assumptions ("Hej!" not "Tjena grabbar").

## Mechanics

- Sentence case everywhere ("Skapa rum"). Upper case only via styling (primary buttons) and for
  the word STOPP.
- Numbers: digits, space as thousands separator ("1 250 poäng"), "s" for seconds ("90 s").
- Dates: "1 dec", "måndag 1 december" (sv-SE locale, Europe/Stockholm).
- Quotes: Swedish style ”…” in body copy is optional; plain "…" is fine.
- Ellipsis character `…` for loading ("Ansluter…").
- Emoji: only in quick phrases, reactions and share text; never as the only label.
- Prices come from the store, localised and with VAT; never hard-code "49 kr".

## i18n keys

- `app/src/i18n/sv.ts` is the source; `en.ts` mirrors every key (checked in CI, FR-160).
- Key shape: `<screen>.<element>` in camelCase, e.g. `home.createRoom`, `lobby.startButton`.
  Shared keys: `common.*` (Avbryt, Klar, Tillbaka …), `a11y.*` (screen-reader-only labels),
  `error.<apiErrorCode>` (one per code in `docs/API.md` §5), `upsell.*` (only on allowed screens).
- Placeholders `{name}`, `{count}`, `{letter}`; plurals `_one` / `_other`.
- Accessibility labels are full sentences without emoji ("Rapportera Alex svar Örebro").

## Shared keys

| Key                 | sv                 | en                  |
| ------------------- | ------------------ | ------------------- |
| `common.cancel`     | Avbryt             | Cancel              |
| `common.done`       | Klar               | Done                |
| `common.back`       | Tillbaka           | Back                |
| `common.close`      | Stäng              | Close               |
| `common.retry`      | Försök igen        | Try again           |
| `common.save`       | Spara              | Save                |
| `common.ok`         | Okej               | OK                  |
| `common.loading`    | Laddar…            | Loading…            |
| `common.connecting` | Ansluter…          | Connecting…         |
| `common.points`     | {count} p          | {count} pts         |
| `common.seconds`    | {count} s          | {count} s           |
| `a11y.back`         | Tillbaka           | Back                |
| `a11y.letterTile`   | Bokstaven {letter} | The letter {letter} |
| `a11y.menu`         | Fler val           | More options        |

## Error codes → copy

| Key                           | sv                                                         | en                                                |
| ----------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| `error.invalid_payload`       | Något gick fel. Försök igen.                               | Something went wrong. Try again.                  |
| `error.not_authenticated`     | Du behöver starta om appen.                                | Please restart the app.                           |
| `error.banned`                | Ditt konto är avstängt till {until}.                       | Your account is suspended until {until}.          |
| `error.rate_limited`          | Lugn i stormen! Vänta en stund och försök igen.            | Easy there! Wait a moment and try again.          |
| `error.invalid_settings`      | Någon inställning är ogiltig. Kontrollera och försök igen. | A setting is invalid. Check and try again.        |
| `error.invalid_nickname`      | Smeknamnet måste vara 2–16 tecken.                         | Nicknames must be 2–16 characters.                |
| `error.invalid_avatar`        | Välj en av figurerna.                                      | Pick one of the avatars.                          |
| `error.profanity`             | Det ordet går inte att använda. Välj ett annat.            | That word can't be used. Pick another one.        |
| `error.pro_required`          | Det här kräver Pro.                                        | This needs Pro.                                   |
| `error.pack_required`         | Den här kategorin ingår i ett paket.                       | This category is part of a pack.                  |
| `error.custom_category_limit` | Du kan ha 3 egna kategorier per rum.                       | You can have 3 custom categories per room.        |
| `error.set_limit`             | Du har redan 50 sparade listor.                            | You already have 50 saved sets.                   |
| `error.room_not_found`        | Vi hittar inget rum med den koden.                         | We can't find a room with that code.              |
| `error.room_closed`           | Rummet är stängt.                                          | The room is closed.                               |
| `error.room_full`             | Rummet är fullt.                                           | The room is full.                                 |
| `error.password_required`     | Rummet har ett lösenord.                                   | The room has a password.                          |
| `error.wrong_password`        | Fel lösenord. Försök igen.                                 | Wrong password. Try again.                        |
| `error.kicked`                | Du har tagits bort från rummet en stund.                   | You have been removed from the room for a while.  |
| `error.blocked`               | Du kan inte gå med i det här rummet.                       | You can't join this room.                         |
| `error.not_member`            | Du är inte med i rummet längre.                            | You're no longer in this room.                    |
| `error.not_host`              | Bara värden kan göra det.                                  | Only the host can do that.                        |
| `error.cannot_kick_self`      | Du kan inte ta bort dig själv.                             | You can't remove yourself.                        |
| `error.wrong_state`           | Spelet har redan gått vidare.                              | The game has already moved on.                    |
| `error.not_enough_players`    | Ni behöver vara minst 2.                                   | You need at least 2 players.                      |
| `error.stop_not_allowed`      | Fyll i fler fält innan du trycker STOPP.                   | Fill in more fields before pressing STOP.         |
| `error.too_late`              | Tiden tog slut innan svaren kom fram.                      | Time ran out before your answers arrived.         |
| `error.answers_hidden`        | Svaren visas när omgången är slut.                         | Answers are shown when the round ends.            |
| `error.override_disabled`     | Värdens beslut är avstängt i det här rummet.               | Host decisions are off in this room.              |
| `error.chat_off`              | Chatten är avstängd.                                       | Chat is off.                                      |
| `error.phrases_only`          | Bara snabbfraser i det här rummet.                         | Quick phrases only in this room.                  |
| `error.chat_muted`            | Din chatt är pausad just nu.                               | Your chat is paused for now.                      |
| `error.already_played`        | Du har redan spelat dagens utmaning.                       | You've already played today's challenge.          |
| `error.wrong_day`             | En ny dag har börjat. Hämtar dagens utmaning…              | A new day has started. Loading today's challenge… |
| `error.update_required`       | Uppdatera appen för att fortsätta spela.                   | Update the app to keep playing.                   |
| `error.network`               | Ingen anslutning. Vi försöker igen…                        | No connection. Retrying…                          |
| `error.unknown`               | Något gick fel. Försök igen.                               | Something went wrong. Try again.                  |
