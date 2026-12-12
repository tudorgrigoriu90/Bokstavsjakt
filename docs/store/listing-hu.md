# Google Play store listing (hu-HU) — DRAFT

- **Story:** BJ-441 · **Status:** draft ready, **Director approval pending** (copy review by a
  native speaker, OQ-249, then Play Console entry as the hu-HU translation of the listing).
- `scripts/check-docs.mjs` checks this file: Play length limits (title ≤ 30, short description
  ≤ 80, full description ≤ 4 000 characters), no competitor names, the required phrases
  ("reklámok nélkül", the support e-mail and the Hungarian privacy policy link).
- Translated from the Romanian and Swedish listings; ASO keywords (to check with a native
  speaker): városos-országos, ország-város, szójáték, társasjáték, játék barátokkal, buli játék,
  kategóriák, betűk.
- Truthfulness: "reklámok nélkül" is true because no ad SDK can ship (`scripts/check-cost.mjs`).
  Hungary has no category packs (OQ-70), so the text offers Pro only. "Akár 50 barát" needs a
  Pro host (stated in the text). Accents are optional (OQ-240).

## Cím

```text
Kubi: Városos-országos
```

## Rövid leírás

```text
Szójáték barátokkal: saját kategóriák, napi kihívás, reklámok nélkül.
```

## Teljes leírás

```text
A Kubi a városos-országos játék barátoknak, családnak és buliba. Kihúzunk egy betűt – neked pedig várost, állatot, keresztnevet és még sok mást kell találnod, ami azzal a betűvel kezdődik. Aki elsőként végez, megnyomja a STOP-ot!

HOGYAN KELL JÁTSZANI
• Hozz létre egy szobát, és hívd meg a barátaidat kóddal, linkkel vagy QR-kóddal. Nem kell fiók.
• Mindenki kategóriánként egy szót ír, amíg le nem jár az idő – vagy amíg valaki meg nem nyomja a STOP-ot.
• Közösen átnézitek a válaszokat. Kétes? Jelentsd.
• Az egyedi válasz 10 pontot ér, a közös 5-öt. Aki az összes kör után a legtöbb pontot gyűjti, nyer!

MAGYARUL, MINT A PAPÍRON
• Az ékezetek elhagyhatók: a „Gyor” ugyanúgy jó, mint a „Győr”.
• Magyar kategóriák: város, vármegye, folyó, fiú- és lánynév, foglalkozás, sport és még sok más.
• Az „Ismert szó” jelzi, ha egy válasz szerepel a játék szótárában.
• Svédországban vagy Romániában is játszol? Válts országot a kezdőképernyőn a zászlóval.

JÁTÉK BARÁTOKKAL – KICSIBEN VAGY NAGYBAN
• Játssz ingyen 2–10 barátoddal, vagy akár 50-nel, ha a házigazdának van Pro-ja.
• Hozz létre saját kategóriákat, és válaszd ki az időt, a körök számát és a játékban lévő betűket.
• Jelszó a szobához, ha csak ti akartok játszani.
• Csevegés gyors üzenetekkel és reakciókkal – tökéletes társasjáték vagy buli játék.

NAPI KIHÍVÁS ÉS GYAKORLÁS
• Minden nap ugyanaz a betű egész Magyarországnak. A ritka válaszok érnek a legtöbbet – milyen magasra jutsz a ranglistán?
• Tartsd meg a sorozatodat, és gyakorolj egyedül az idő ellen, akár internet nélkül is.

TISZTESSÉGES ÉS BIZTONSÁGOS
• Reklámok nélkül – soha.
• Nincsenek jutalomdobozok és játékpénz. A Pro egyszeri vásárlás.
• Szűrő a nem megfelelő szavakra, jelentés és letiltás. Szabad csevegés csak 13 éves kortól.
• 13 év alatt: nincsenek nyilvános szobák, a csevegésben csak gyors üzenetek, és soha nincs statisztika vagy hibajelentés.
• Nincs fiók, e-mail-cím vagy telefonszám. Az adataidat bármikor exportálhatod és törölheted.

PRO (EGYSZERI VÁSÁRLÁS)
• Szobák akár 50 játékossal
• Korlátlan saját kategória és mentett kategória-összeállítások
• Részletes statisztika és a szezonális kategóriák egész évben

Adatvédelmi tájékoztató: https://<domain>/adatvedelem
Kérdésed vagy ötleted van? Írj nekünk: info@nytta-ai.se
```

## Egyéb (Play Console)

| Field              | Value (draft)                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Privacy policy URL | The listing has one URL for all languages: keep `https://<domain>/integritet`; the Hungarian page is linked from it |
| In-app purchases   | Pro only in Hungary (no packs, OQ-70)                                                                               |
| Everything else    | As in `docs/store/listing-sv.md`                                                                                    |

## Screenshots (hu-HU)

Same eight screens as the Swedish listing, captured with the Hungarian UI and a Hungarian room.
Captions (≤ 5 words): „Egy betű. Mindenki mindenki ellen.”, „Városos-országos – magyarul”, „Aki
végez, STOP-ot nyom!”, „Nézzétek át együtt”, „Ki nyeri az estét?”, „Akár 50 barát”, „Napi
kihívás Magyarországnak”, „Saját kategóriák”.
