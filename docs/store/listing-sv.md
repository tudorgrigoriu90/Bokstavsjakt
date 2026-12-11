# Google Play store listing (sv-SE) — DRAFT

- **Story:** BJ-302 · **Status:** draft ready, **Director approval pending** (copy review, then
  Play Console entry). Requirements: PRD §4 (ASO), §1.1 (no competitor names), FR-095.
- `scripts/check-docs.mjs` checks this file: Play length limits (title ≤ 30, short description
  ≤ 80, full description ≤ 4 000 characters), no competitor names, the required phrases
  ("inga reklamavbrott", the support e-mail and the privacy policy link).
- ASO keywords used (PRD §4): stad land flod, stad land, ordspel, sällskapsspel, spel med vänner,
  kategorispel, festspel, frågesport, partyspel, bokstavsspel.
- Truthfulness: "inga reklamavbrott" / "inga annonser" is true because no ad SDK can ship
  (`scripts/check-cost.mjs`). "Upp till 50 vänner" needs a Pro host (stated in the text).
- App name: **Kubi** (owner decision 2026-12-05, OQ-62, BJ-338), confirmed as final 2026-12-11
  (BJ-300, package id `se.nyttaai.kubi`, OQ-98). Title format (owner, 2026-12-11, BJ-444): the
  brand "Kubi" plus a descriptor in the store language, which is the phrase players search for.

## Titel

```text
Kubi: Stad, land, flod & mer
```

## Kort beskrivning

```text
Svenskt ordspel med vänner – egna kategorier, å ä ö och inga reklamavbrott.
```

## Fullständig beskrivning

```text
Kubi är det svenska Stad, land, flod-spelet för kompisgänget, familjen och festen. En bokstav dras – sedan gäller det att hitta en stad, ett djur, en artist och mycket mer som börjar på just den bokstaven. Först klar trycker STOPP!

SÅ SPELAR NI
• Skapa ett rum och bjud in med kod, länk eller QR-kod. Inget konto behövs.
• Alla skriver ett ord per kategori innan tiden tar slut – eller tills någon trycker STOPP.
• Ni granskar varandras svar tillsammans. Tveksamt? Rapportera det.
• Unikt svar ger 10 poäng, delat svar 5 poäng. Bäst efter alla omgångar vinner!

RIKTIG SVENSKA
• Å, Ä och Ö är egna bokstäver – Örebro räknas på Ö och Åmål på Å.
• Svenska kategorier: landskap, svensk mat, fikabröd, artister, sport och mycket mer.
• Smart rättning som förstår små stavfel i långa ord.

SPEL MED VÄNNER – STORT ELLER LITET
• Spela med 2 till 10 vänner gratis, eller upp till 50 när värden har Pro.
• Gör egna kategorier och ställ in tid, antal omgångar och vilka bokstäver som är med.
• Lösenord på rummet om ni vill vara ifred.
• Chatt med snabbfraser och reaktioner – perfekt som sällskapsspel och partyspel.

DAGENS UTMANING OCH ÖVA SJÄLV
• Samma bokstav för hela Sverige varje dag. Ovanliga svar ger mest poäng – hur högt kommer du på topplistan?
• Håll igång din svit och öva själv mot klockan, även utan nät.

SCHYSST OCH TRYGGT
• Inga reklamavbrott. Inga annonser, aldrig.
• Inga lootboxar och ingen spelvaluta. Pro är ett engångsköp.
• Filter mot olämpliga ord, rapportera och blockera spelare. Fri chatt bara för dig som är 13 år eller äldre.
• Under 13 år: inga offentliga rum, bara snabbfraser i chatten och aldrig statistik eller felrapporter.
• Inget konto, ingen e-post, inget telefonnummer. Du kan exportera och radera din data när du vill.

PRO (ENGÅNGSKÖP)
• Rum med upp till 50 spelare
• Obegränsat med egna kategorier och sparade kategorilistor
• Utökad statistik och säsongslistor för alltid

Kubi är ett ordspel och kategorispel för alla som gillar frågesport, festspel och klassiska bokstavsspel – nu på riktig svenska.

Integritetspolicy: https://kubi.nytta-ai.se/integritet
Frågor eller tips? Mejla info@nytta-ai.se
```

## Övrigt (Play Console)

| Field              | Value (draft)                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Category           | Games → Word                                                                                                                                                                                                                      |
| Tags               | Word, Party, Multiplayer, Trivia (choose the closest offered)                                                                                                                                                                     |
| Contact e-mail     | info@nytta-ai.se (Director to confirm)                                                                                                                                                                                            |
| Privacy policy URL | `https://kubi.nytta-ai.se/integritet`                                                                                                                                                                                             |
| Ads                | "No, my app does not contain ads"                                                                                                                                                                                                 |
| Content rating     | IARC questionnaire: user interaction (chat, UGC), no gambling, no violence; target 13+ (PEGI 12 / USK 12 expected)                                                                                                                |
| Target audience    | 13+ (not designed for children under 13)                                                                                                                                                                                          |
| Data safety        | From `docs/PRIVACY.md` (records P1–P13, plus P15 since 2026-12-11: optional Google account → declare e-mail address, name and user id as _optional_, for account management): no data sold, encrypted in transit, deletion in app |
| In-app purchases   | Yes (Pro 49 kr, packs 19 kr, all packs 79 kr — D3)                                                                                                                                                                                |

## Screenshots (to capture from the real app, Folkkonst look)

Phone portrait 1080 × 1920 (or 1080 × 2400), Swedish UI, light theme, real data from a test room,
no personal data. Caption text is part of the image; keep it ≤ 5 words.

| #   | Screen (docs/design)          | Caption (sv)                     |
| --- | ----------------------------- | -------------------------------- |
| 1   | 07 Letter reveal (Ö)          | En bokstav. Alla mot alla.       |
| 2   | 08 Answering (filled fields)  | Stad, land, flod – på svenska    |
| 3   | 09 STOPP overlay              | Först klar trycker STOPP!        |
| 4   | 10 Validation with ✓ Känt ord | Granska svaren tillsammans       |
| 5   | 12 Podium                     | Vem vinner kvällen?              |
| 6   | 06 Lobby, many players        | Upp till 50 vänner               |
| 7   | 13 Daily challenge results    | Dagens utmaning för hela Sverige |
| 8   | 04 Category picker            | Gör egna kategorier              |

Feature graphic (1024 × 500): the LetterTile "Ö" with the wheat ring on Linne, the wordmark, a
painted flower ornament (original), no text other than the name.
