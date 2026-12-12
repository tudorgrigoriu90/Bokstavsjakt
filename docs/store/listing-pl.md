# Google Play store listing (pl-PL) — DRAFT

- **Story:** BJ-429 · **Status:** draft ready, **native review pending** (copy review by a native
  speaker, then Play Console entry as the pl-PL translation of the listing).
- `scripts/check-docs.mjs` checks this file: Play length limits (title ≤ 30, short description
  ≤ 80, full description ≤ 4 000 characters), no competitor names, the required phrases
  ("bez reklam", the support e-mail and the Polish privacy policy link).
- ASO keywords: państwa-miasta, państwa miasta, gra słowna, gra ze znajomymi, gra towarzyska,
  gra imprezowa, kategorie, litery.
- Truthfulness: "bez reklam" is true because no ad SDK can ship (`scripts/check-cost.mjs`).
  Poland has no category packs yet, so the text offers Pro only. "Do 50 graczy" needs a Pro host
  (stated in the text). Diacritics are optional: the Polish registry entry folds ą, ć, ę, ł, ń, ó,
  ś, ź, ż to plain letters (`packages/game-core/src/languages/pl.json`).

## Tytuł

```text
Kubi: Państwa-miasta
```

## Krótki opis

```text
Gra słowna ze znajomymi: własne kategorie, wyzwanie dnia, bez reklam.
```

## Pełny opis

```text
Kubi to gra „Państwa-miasta” dla znajomych, rodziny i na imprezy. Losowana jest litera – potem trzeba znaleźć miasto, zwierzę, imię i wiele więcej na tę literę. Kto pierwszy skończy, naciska STOP!

JAK GRAĆ
• Utwórz pokój i zaproś znajomych kodem, linkiem lub kodem QR. Nie potrzebujesz konta.
• Każdy wpisuje po jednym słowie w każdej kategorii, aż skończy się czas – albo ktoś naciśnie STOP.
• Sprawdzajcie odpowiedzi razem. Masz wątpliwości? Zgłoś.
• Unikalna odpowiedź daje 10 punktów, powtórzona 5 punktów. Wygrywa ten, kto po wszystkich rundach ma najwięcej punktów!

PO POLSKU, JAK NA PAPIERZE
• Polskie znaki nie są obowiązkowe: „Lodz” jest tak samo dobre jak „Łódź”.
• Polskie kategorie: państwo, miasto, imię, zwierzę, roślina, rzecz, zawód i rzeka.
• „Znane słowo” pokazuje, kiedy odpowiedź jest w słowniku gry.
• Grasz też w Szwecji lub w Rumunii? Zmień kraj flagą na ekranie głównym.

GRA ZE ZNAJOMYMI – W MAŁYM LUB DUŻYM GRONIE
• Graj za darmo z 2 do 10 znajomymi albo nawet z 50, gdy gospodarz ma Pro.
• Twórz własne kategorie i wybieraj czas, liczbę rund i litery w grze.
• Hasło do pokoju, jeśli chcecie grać tylko we własnym gronie.
• Czat z szybkimi frazami i reakcjami – idealny jako gra towarzyska albo imprezowa.

WYZWANIE DNIA I TRENING
• Codziennie ta sama litera dla całej Polski. Rzadkie odpowiedzi dają najwięcej punktów – jak wysoko zajdziesz w rankingu?
• Dbaj o swoją serię i trenuj sam na czas, nawet bez internetu.

UCZCIWIE I BEZPIECZNIE
• Bez reklam, nigdy.
• Bez skrzynek z nagrodami i bez waluty w grze. Pro to jednorazowy zakup.
• Filtr nieodpowiednich słów, zgłaszanie i blokowanie. Swobodny czat dopiero od 13 lat.
• Poniżej 13 lat: bez pokoi publicznych, w czacie tylko szybkie frazy i nigdy statystyk ani raportów błędów.
• Bez konta, bez e-maila, bez numeru telefonu. Swoje dane możesz w każdej chwili wyeksportować i usunąć.

PRO (JEDNORAZOWY ZAKUP)
• Pokoje do 50 graczy
• Własne kategorie bez limitu i zapisane listy kategorii
• Rozszerzone statystyki i kategorie sezonowe przez cały rok

Polityka prywatności: https://<domena>/prywatnosc
Pytania lub sugestie? Napisz do nas: info@nytta-ai.se
```

## Inne (Play Console)

| Field              | Value (draft)                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Privacy policy URL | The listing has one URL for all languages: keep `https://<domain>/integritet`; the Polish page is linked from it |
| In-app purchases   | Pro only in Poland (no packs yet)                                                                                |
| Everything else    | As in `docs/store/listing-sv.md`                                                                                 |

## Screenshots (pl-PL)

Same eight screens as the Swedish listing, captured with the Polish UI and a Polish room.
Captions (≤ 5 words): „Jedna litera. Wszyscy przeciw wszystkim.”, „Państwa-miasta – po polsku”,
„Kto pierwszy, naciska STOP!”, „Sprawdzajcie odpowiedzi razem”, „Kto wygra wieczór?”, „Do 50
znajomych”, „Wyzwanie dnia dla Polski”, „Twórz własne kategorie”.
