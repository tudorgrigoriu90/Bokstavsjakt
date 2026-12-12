# Google Play store listing (cs-CZ) — DRAFT

- **Story:** BJ-433 · **Status:** draft ready, **Director approval pending** (copy review by a
  native speaker, OQ-228, then Play Console entry as the cs-CZ translation of the listing).
- `scripts/check-docs.mjs` checks this file: Play length limits (title ≤ 30, short description
  ≤ 80, full description ≤ 4 000 characters), no competitor names, the required phrases
  ("bez reklam", the support e-mail and the Czech privacy policy link).
- ASO keywords: jméno město zvíře věc, slovní hra, hra s přáteli, společenská hra, párty hra,
  kategorie, písmena.
- Truthfulness: "bez reklam" is true because no ad SDK can ship (`scripts/check-cost.mjs`).
  Czechia has no category packs yet (OQ-70), so the text offers Pro only. "Až 50 hráčů" needs a
  Pro host (stated in the text). Diacritics are optional (the registry folds č, ř, ů, ň …).

## Název

```text
Kubi: Jméno, město, zvíře, věc
```

## Krátký popis

```text
Slovní hra s přáteli: vlastní kategorie, denní výzva a bez reklam.
```

## Úplný popis

```text
Kubi je hra „Jméno, město, zvíře, věc“ pro kamarády, rodinu i večírky. Vylosuje se písmeno – a pak musíš najít město, zvíře, jméno a spoustu dalšího, co začíná právě na to písmeno. Kdo je hotov první, mačká STOP!

JAK SE HRAJE
• Založ místnost a pozvi kamarády kódem, odkazem nebo QR kódem. Účet nepotřebuješ.
• Všichni píšou ke každé kategorii jedno slovo, dokud nevyprší čas – nebo dokud někdo nezmáčkne STOP.
• Odpovědi kontrolujete společně. Pochybuješ? Klepni na Nahlásit.
• Jedinečná odpověď dává 10 bodů, stejná 5 bodů. Kdo má po všech kolech nejvíc bodů, vyhrává!

ČESKY, JAKO NA PAPÍŘE
• Diakritika není povinná: „Plzen“ platí stejně jako „Plzeň“.
• Klasické kategorie jako ve hře na papíře: jména, města, zvířata, věci a mnoho dalších.
• „Známé slovo“ ti ukáže, když je odpověď ve slovníku hry.
• Hraješ i ve Švédsku nebo v Rumunsku? Zemi změníš vlajkou na úvodní obrazovce.

HRA S PŘÁTELI – V MALÉ I VELKÉ PARTĚ
• Hraj zdarma se 2 až 10 kamarády, nebo až s 50 hráči, když má hostitel Pro.
• Vytvoř si vlastní kategorie a nastav čas, počet kol a písmena ve hře.
• Heslo pro místnost, pokud chcete být jen mezi sebou.
• Chat s rychlými frázemi a reakcemi – ideální jako společenská nebo párty hra.

DENNÍ VÝZVA A TRÉNINK
• Každý den stejné písmeno pro celé Česko. Vzácné odpovědi dávají nejvíc bodů – jak vysoko se dostaneš v žebříčku?
• Udržuj svoji sérii a trénuj sólo proti hodinám, i bez internetu.

FÉROVĚ A BEZPEČNĚ
• Bez reklam, nikdy.
• Žádné truhly s náhodnými odměnami a žádná herní měna. Pro je jednorázový nákup.
• Filtr nevhodných slov, nahlašování a blokování. Volný chat jen od 13 let.
• Pod 13 let: žádné veřejné místnosti, v chatu jen rychlé fráze a nikdy žádné statistiky ani hlášení o chybách.
• Žádný účet, žádný e-mail, žádné telefonní číslo. Svoje data si můžeš kdykoli vyexportovat a smazat.

PRO (JEDNORÁZOVÝ NÁKUP)
• Místnosti až pro 50 hráčů
• Neomezeně vlastních kategorií a uložené sady kategorií
• Rozšířené statistiky a sezónní kategorie po celý rok

Zásady ochrany soukromí: https://<doména>/soukromi
Otázky nebo nápady? Napiš nám na info@nytta-ai.se
```

## Ostatní (Play Console)

| Field              | Value (draft)                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Privacy policy URL | The listing has one URL for all languages: keep `https://<domain>/integritet`; the Czech page is linked from it |
| In-app purchases   | Pro only in Czechia (no packs yet, OQ-70)                                                                       |
| Everything else    | As in `docs/store/listing-sv.md`                                                                                |

## Screenshots (cs-CZ)

Same eight screens as the Swedish listing, captured with the Czech UI and a Czech room.
Captions (≤ 5 words): „Jedno písmeno. Všichni proti všem.“, „Jméno, město, zvíře, věc – česky“,
„Kdo dřív skončí, mačká STOP!“, „Kontrolujte odpovědi společně“, „Kdo vyhraje dnešní večer?“,
„Až 50 hráčů“, „Denní výzva pro celé Česko“, „Vytvoř si vlastní kategorie“.
