# Google Play store listing (ro-RO) — DRAFT

- **Story:** BJ-360 · **Status:** draft ready, **Director approval pending** (copy review by a
  native speaker, then Play Console entry as the ro-RO translation of the listing).
- `scripts/check-docs.mjs` checks this file: Play length limits (title ≤ 30, short description
  ≤ 80, full description ≤ 4 000 characters), no competitor names, the required phrases
  ("fără reclame", the support e-mail and the Romanian privacy policy link).
- ASO keywords: țări orașe ape, joc de cuvinte, joc cu prietenii, joc de societate, joc de
  petrecere, categorii, litere.
- Title format (owner, 2026-12-11, BJ-444): the brand "Kubi" plus a descriptor in the store
  language, which is the phrase players search for (OQ-98).
- Truthfulness: "fără reclame" is true because no ad SDK can ship (`scripts/check-cost.mjs`).
  Romania has no category packs yet (OQ-70), so the text offers Pro only. "Până la 50 de
  prieteni" needs a Pro host (stated in the text). Diacritics are optional (OQ-69).

## Titlu

```text
Kubi: Țări orașe ape și altele
```

## Descriere scurtă

```text
Joc de cuvinte cu prietenii: categorii proprii, provocarea zilei, fără reclame.
```

## Descriere completă

```text
Kubi este jocul „Țări, orașe, ape” pentru prieteni, familie și petreceri. Se trage o literă – apoi trebuie să găsești un oraș, un animal, un prenume și multe altele care încep cu acea literă. Primul gata apasă STOP!

CUM SE JOACĂ
• Creează o cameră și invită-ți prietenii cu un cod, un link sau un cod QR. Nu ai nevoie de cont.
• Toți scriu câte un cuvânt pe categorie până expiră timpul – sau până apasă cineva STOP.
• Verificați împreună răspunsurile. Ai dubii? Raportează.
• Un răspuns unic aduce 10 puncte, unul împărțit 5 puncte. Cine are cele mai multe puncte după toate rundele câștigă!

ÎN ROMÂNĂ, CA PE HÂRTIE
• Diacriticele nu sunt obligatorii: „Brasov” e la fel de bun ca „Brașov”.
• Categorii românești: orașe, județe, râuri, mâncăruri, sport și multe altele.
• „Cuvânt cunoscut” îți arată când un răspuns e în dicționarul jocului.
• Joci și în Suedia? Schimbă țara cu steagul de pe ecranul principal.

JOC CU PRIETENII – MIC SAU MARE
• Joacă gratuit cu 2 până la 10 prieteni, sau până la 50 când gazda are Pro.
• Creează categorii proprii și alege timpul, numărul de runde și literele din joc.
• Parolă pentru cameră, dacă vreți să fiți doar voi.
• Chat cu fraze rapide și reacții – perfect ca joc de societate sau de petrecere.

PROVOCAREA ZILEI ȘI EXERSARE
• Aceeași literă pentru toată România în fiecare zi. Răspunsurile rare aduc cele mai multe puncte – cât de sus ajungi în clasament?
• Păstrează-ți seria și exersează singur contra cronometru, chiar și fără internet.

CORECT ȘI SIGUR
• Fără reclame, niciodată.
• Fără cutii cu recompense și fără monedă de joc. Pro este o cumpărătură unică.
• Filtru pentru cuvinte nepotrivite, raportare și blocare. Chat liber doar de la 13 ani.
• Sub 13 ani: fără camere publice, doar fraze rapide în chat și niciodată statistici sau rapoarte de erori.
• Fără cont, fără e-mail, fără număr de telefon. Îți poți exporta și șterge datele oricând.

PRO (CUMPĂRĂTURĂ UNICĂ)
• Camere cu până la 50 de jucători
• Categorii proprii nelimitate și liste de categorii salvate
• Statistici extinse și categoriile de sezon tot anul

Politica de confidențialitate: https://kubi.nytta-ai.se/confidentialitate
Întrebări sau sugestii? Scrie-ne la info@nytta-ai.se
```

## Altele (Play Console)

| Field              | Value (draft)                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Privacy policy URL | The listing has one URL for all languages: keep `https://kubi.nytta-ai.se/integritet`; the Romanian page is linked from it |
| In-app purchases   | Pro only in Romania (no packs yet, OQ-70)                                                                                  |
| Everything else    | As in `docs/store/listing-sv.md`                                                                                           |

## Screenshots (ro-RO)

Same eight screens as the Swedish listing, captured with the Romanian UI and a Romanian room.
Captions (≤ 5 words): „O literă. Toți contra toți.”, „Țări, orașe, ape – în română”, „Primul gata
apasă STOP!”, „Verificați răspunsurile împreună”, „Cine câștigă seara?”, „Până la 50 de prieteni”,
„Provocarea zilei pentru România”, „Creează categorii proprii”.
