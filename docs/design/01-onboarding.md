# 01 · Intro / onboarding (+ age and consent)

- **Route:** `/onboarding` (first launch only; re-openable from Settings → "Så spelar du")
- **Requirements:** FR-001, FR-002, FR-003, FR-005, FR-006, LEG-2, §9.1 (60-second promise)
- **Flow:** 3 intro cards (skippable) → nickname + avatar → age → analytics consent → Home (or
  straight into the join flow when the app was opened from a room link).

## Wireframe

Step A — intro card (1 of 3):

```text
+----------------------------------------+
|                               Hoppa över|  <- link button, 48dp hit
|                                        |
|        (painted flower ornament)       |
|                                        |
|              +--------+                |
|              |   B    |                |  <- LetterTile md (the example letter)
|              +--------+                |
|                                        |
|      En bokstav. Åtta kategorier.      |  <- h1
|   Skriv ett ord per kategori som       |
|   börjar på bokstaven – snabbt!        |  <- body
|  +----------------------------------+  |
|  | Exempel med bokstaven B          |  |  <- worked example (BJ-482)
|  | Land                     Belgien |  |
|  | Stad                       Borås |  |
|  | Djur                       Björn |  |
|  | Frukt                      Banan |  |
|  +----------------------------------+  |
|                o  •  o                 |  <- page dots (1/3)
|  +----------------------------------+  |
|  |              NÄSTA               |  |  <- Button primary
|  +----------------------------------+  |
+----------------------------------------+
```

Card 3 also says how you can play: alone, against the computer, or with friends in a room from
two players (`onboarding.card3.ways`, BJ-482). The example words are per UI language.

Step B — nickname and avatar:

```text
+----------------------------------------+
| Vem är du?                             |  <- TopBar (no back on first step)
|========================================|
|  Smeknamn                              |
|  +----------------------------------+  |
|  | Alex                        4/16 |  |  <- TextField, autofocus
|  +----------------------------------+  |
|  Välj figur                            |
|  ( )( )( )( )( )( )                    |
|  ( )(*)( )( )( )( )                    |  <- 4x6 avatar grid, 56dp each,
|  ( )( )( )( )( )( )                    |     selected = thick primary ring + check
|  ( )( )( )( )( )( )                    |
|                                        |
|  +----------------------------------+  |
|  |             FORTSÄTT             |  |  <- disabled until nickname valid
|  +----------------------------------+  |
+----------------------------------------+
```

Step C — age (bottom sheet over step B):

```text
+----------------------------------------+
|  Hur gammal är du?                     |
|  Fri chatt finns bara för dig som      |
|  är 13 år eller äldre.                 |
|  +----------------------------------+  |
|  |     JAG ÄR 13 ÅR ELLER ÄLDRE     |  |  <- primary
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |         Jag är yngre än 13       |  |  <- tertiary
|  +----------------------------------+  |
+----------------------------------------+
```

Step D — analytics consent (bottom sheet):

```text
+----------------------------------------+
|  Får vi lära oss av hur appen används? |
|  Anonym statistik och kraschrapporter  |
|  hjälper oss att göra spelet bättre.   |
|  Inga svar, inga smeknamn. Du kan      |
|  ändra dig i Inställningar.            |
|  Läs mer                               |  <- link → privacy policy
|  +----------------------------------+  |
|  |             JA, GÄRNA            |  |  <- secondary (equal weight)
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |             NEJ TACK             |  |  <- secondary (equal weight)
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                               | sv                                                                                                                                   | en                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `onboarding.skip`                 | Hoppa över                                                                                                                           | Skip                                                                                                                        |
| `onboarding.card1.title`          | En bokstav. Åtta kategorier.                                                                                                         | One letter. Eight categories.                                                                                               |
| `onboarding.card1.body`           | Skriv ett ord per kategori som börjar på bokstaven – snabbt!                                                                         | Write one word per category starting with the letter – fast!                                                                |
| `onboarding.card2.title`          | Först klar trycker STOPP                                                                                                             | First one done presses STOP                                                                                                 |
| `onboarding.card2.body`           | Då har alla tre sekunder på sig att bli klara.                                                                                       | Then everyone has three seconds to finish.                                                                                  |
| `onboarding.card3.title`          | Ni granskar varandra                                                                                                                 | You review each other                                                                                                       |
| `onboarding.card3.body`           | Unikt svar ger 10 p, delat svar 5 p. Tveksamt? Rapportera det.                                                                       | Unique answer 10 pts, shared 5 pts. Doubtful? Report it.                                                                    |
| `onboarding.next`                 | Nästa                                                                                                                                | Next                                                                                                                        |
| `onboarding.start`                | Kom igång                                                                                                                            | Get started                                                                                                                 |
| `onboarding.profile.title`        | Vem är du?                                                                                                                           | Who are you?                                                                                                                |
| `onboarding.profile.nickname`     | Smeknamn                                                                                                                             | Nickname                                                                                                                    |
| `onboarding.profile.nicknameHelp` | 2–16 tecken. Syns för de du spelar med.                                                                                              | 2–16 characters. Visible to the people you play with.                                                                       |
| `onboarding.profile.avatar`       | Välj figur                                                                                                                           | Pick an avatar                                                                                                              |
| `onboarding.profile.continue`     | Fortsätt                                                                                                                             | Continue                                                                                                                    |
| `onboarding.age.title`            | Hur gammal är du?                                                                                                                    | How old are you?                                                                                                            |
| `onboarding.age.body`             | Fri chatt finns bara för dig som är 13 år eller äldre.                                                                               | Free chat is only for players aged 13 or older.                                                                             |
| `onboarding.age.yes`              | Jag är 13 år eller äldre                                                                                                             | I'm 13 or older                                                                                                             |
| `onboarding.age.no`               | Jag är yngre än 13                                                                                                                   | I'm under 13                                                                                                                |
| `onboarding.consent.title`        | Får vi lära oss av hur appen används?                                                                                                | May we learn from how the app is used?                                                                                      |
| `onboarding.consent.body`         | Anonym statistik och kraschrapporter hjälper oss att göra spelet bättre. Inga svar, inga smeknamn. Du kan ändra dig i Inställningar. | Anonymous statistics and crash reports help us improve the game. No answers, no nicknames. You can change this in Settings. |
| `onboarding.consent.readMore`     | Läs mer                                                                                                                              | Read more                                                                                                                   |
| `onboarding.consent.accept`       | Ja, gärna                                                                                                                            | Yes, please                                                                                                                 |
| `onboarding.consent.decline`      | Nej tack                                                                                                                             | No thanks                                                                                                                   |

## States

- **Nickname invalid:** < 2 chars → helper stays neutral until blur, then `error.invalid_nickname`;
  profanity → `error.profanity` from `update_profile` shown under the field; button stays enabled
  so the server answer can be shown.
- **Saving:** Fortsätt shows the loading state while `ensure_profile` + `update_profile` run.
- **Offline on first launch:** anonymous sign-in needs the network → full-screen offline state
  (see 19, `offline`) with "Försök igen"; intro cards still work offline.
- **Under 13:** profile flag `ageConfirmed=false`; free-text chat and public rooms disabled
  (FR-005). No extra screen; Settings shows it.
- **Consent:** both buttons equal weight (no dark pattern). Default if the sheet is dismissed:
  declined.
- **Opened from a room link:** after step D go straight to Join (05) with the code filled in.
- **Reduced motion:** cards cross-fade instead of sliding.

## Accessibility

- Focus order: skip → card text → dots (`"Sida 1 av 3"`) → Nästa.
- Avatar grid: each item `accessibilityRole="radio"`, label `"Figur {n}: {description}"`, state
  selected; group label "Välj figur".
- Sheets trap focus; the title is announced when they open.
- Nickname field announces the counter only on demand (`accessibilityHint` "2 till 16 tecken").

## Tokens and components

`color.background`, `Ornament(flower)` on intro cards only, `LetterTile md`, `TopBar`,
`TextField`, `Avatar 56` grid, `Button primary/secondary/tertiary/link`, `Sheet`,
`fontSize.h1` for card titles.
