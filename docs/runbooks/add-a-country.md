# Runbook: add a country

How a new game country (Polska `pl`, Česko `cs`, Ελλάδα `el`, Magyarország `hu`, …) is added on
top of the country registry (BJ-425). Follow it literally, in the order of the four stories of the
country in `docs/BACKLOG.md` (epic BJ-E24): **1 core rules → 2 dictionaries → 3 server → 4 app,
web and store**. Each story is one commit; the rules of `CLAUDE.md` apply (TDD, `npm run verify`,
the story's `Status:` set to DONE in the same commit).

A country is **data in files named by its code**. You create new files; you do not edit code that
names Sweden or Romania, and nothing in the app, the server or the pipeline compares with a
country code. The few shared files that list countries are **generated**; a merge conflict in one
of them is fixed by running the generator again, never by hand.

Throughout, `<code>` is the two-letter code (`pl`), `<Code>` your story key (`BJ-426`).

## 0. Before you start

- Work on your own branch from the commit that has BJ-425 (`git checkout -B <code>-work …`).
- The feature freeze of `CLAUDE.md` is lifted for epic BJ-E24 on branches (owner decision).
- Read `docs/OPEN-QUESTIONS.md` OQ-69, OQ-70, OQ-95 (letters and folding per country) and
  OQ-200…OQ-209 (the decisions of the registry). Record your own decisions in the OQ block of your
  country: **pl OQ-210…219, cs OQ-220…229, el OQ-230…239, hu OQ-240…249**.
- Your registry `order`: **pl 3, cs 4, el 5, hu 6** (OQ-209). Two countries may not share one.
- Your migration timestamps: the block your brief gives you; if it gives none, **pl
  `20261213100000`–`20261213105900`, cs `…110000`–`…115900`, el `…120000`–`…125900`, hu
  `…130000`–`…135900`** (same day `20261213`). Every migration of a country is named
  `<timestamp>_bj_country_<code>_<what>.sql`; the data-source README lists the files with
  `_bj_country_<code>_` in their name.
- Never edit a migration that is on `main`. A change to data that a migration on `main` loaded is
  a **new** migration (the registration and data migrations below replace their rows, so a new
  migration with the same statement is all it takes).

### The generator

```bash
npm run gen:countries                 # rewrites every *.gen.ts / *.gen.js from the per-country files
npm run gen:countries -- --check      # fails when one is stale (part of npm run verify)
node scripts/gen-countries.mjs --sql <code>   # prints the migration that registers the country
```

Generated files (never edit them by hand; on a merge conflict take either side and rerun):
`packages/game-core/src/languages/registry.gen.ts`, `packages/content/src/countries.gen.ts`,
`packages/content/src/dictionaries.gen.ts`, `packages/content/src/profanity-lists.gen.ts`,
`packages/content/src/phrase-texts.gen.ts`, `pipeline/src/countries/index.gen.ts`,
`app/src/i18n/languages.gen.ts`, `supabase/functions/_shared/push-text/index.gen.ts`,
`web/assets/languages.gen.js`. Other generated shared files and their commands:
`packages/content/data/profanity.json` (`npm run profanity -w @bokstavsjakt/content`),
`docs/LICENSES.md` (`npm run licenses -w @bokstavsjakt/content`), the bundles in
`packages/content/dictionaries/<code>/` and everything in `supabase/seed/<code>/`
(`npm run build -w @bokstavsjakt/pipeline`).

## Story 1 · Core rules (BJ-426 pl, BJ-430 cs, BJ-434 el, BJ-438 hu)

Goal: the rules know the country; the server has its registry row. Nothing is visible to players
yet (`enabled: false`, no content).

1. **Tests first:** create `packages/game-core/test-vectors/countries/<code>.json` with
   `language`, `alphabet`, `defaultPool` and `cases` (ops `normalize`, `firstLetter`,
   `sameAnswer`, `localDate`, `validatePool`), **without** a `definition` key. Copy the shape of
   `test-vectors/countries/qq.json` (the test-only Greek-letter country). Cover every folded
   letter of OQ-95, upper and lower case, a decomposed accent (NFC), the article rule, a letter
   outside `defaultPool`, both clock changes of the time zone and midnight in winter and summer.
   Both `packages/game-core/test/countries.test.ts` and `supabase/tests/countries.test.ts` pick
   the file up by itself; edit neither.
2. Create the registry row `packages/game-core/src/languages/<code>.json`. Copy `ro.json` and set
   every field (the parser in `packages/game-core/src/languages/index.ts` documents each):
   - `code`, `order` (see §0), `enabled: false`, `flag`, `name` (in the language), `nameEn`,
     `names` (the country's name in the other app languages, e.g. `{ "sv": "Polen", "ro":
"Polonia" }`), `uiLanguage` (= `<code>`), `locale` (`pl-PL`), `timeZone`
     (`Europe/Warsaw`), `utcOffsetMinutes` (standard time: 60 for CET, 120 for EET; the server
     refuses a zone that does not follow the EU summer-time rule).
   - `alphabet`: upper-case letters, one code point each, in collation order; `defaultPool`: the
     letters drawn (OQ-95), a subset. Digraphs (Czech Ch, Hungarian Cs, Sz …) are not letters:
     they count under their first letter.
   - `neverFold`: lower-case alphabet letters that are never folded (Swedish å ä ö); `folding`:
     lower-case character → replacement, applied **after** lower-casing. A key is one code point;
     a value may be longer (`"ß": "ss"`). Greek: the tonos and dialytika vowels **and `"ς": "σ"`**
     (JavaScript lower-cases Σ at a word end to ς).
   - `articles`: leading articles, written **in folded form** (the server refuses others);
     `firstLetterArticle`: `"either"` (the article's or the next word's letter counts, BJ-386) or
     `"next"` (only the next word's) (OQ-207).
   - `monthsShort` (12 names) and `dateFormat` (`"{day} {month}"`, Czech `"{day}. {month}"`).
   - `diacriticsHint`: `[typed, counts as]` pairs of the folding shown as "diacritics are
     optional" (empty: no hint).
   - `profanityLists`: the list languages for the country's text, e.g. `["pl", "en"]`.
   - `defaultCategories: []` (story 3 fills it), `store: null`, `web: null` (story 4).
3. `npm run gen:countries`.
4. The server row: `node scripts/gen-countries.mjs --sql <code> > supabase/migrations/<timestamp>_bj_country_<code>_register.sql`
   (use `node`, not `npm run`: npm prints its own lines into the file).
5. Run `npm run typecheck`, `npm test -w @bokstavsjakt/game-core`, and
   `cd supabase && npx jest tests/countries.test.ts tests/lang-columns.test.ts --coverage=false`.
   The registry parity test compares every field of your JSON with `public.languages`; it fails
   when the JSON changed without a new register migration.

## Story 2 · Dictionaries (BJ-427 pl, BJ-431 cs, BJ-435 el, BJ-439 hu)

Goal: the bundles, the SQL seed, the profanity list and the country's data-source README.

1. **Tests first:** pipeline tests for your seeds and queries in a new file
   `pipeline/test/<code>.test.ts` (e.g. a recorded query selects the right classes, a name list
   keeps names in your script, a hand list has no duplicates). Content tests for known words in a
   new file `packages/content/test/<code>.test.ts` (`isKnownWord('<code>', 'stad', 'Kraków')`).
2. The country's pipeline module `pipeline/src/countries/<code>.ts` exporting
   `country: PipelineCountry` (copy `ro.ts`; the fields are documented in `pipeline/src/country.ts`):
   - `languageName`; `inputs`: dictionary type → seed lists (`pipeline/seed/<code>/<list>.txt`).
     Reuse a shared type id where the meaning is the same (`stad`, `land`, `djur`, `fornamn`, …);
     a type only your country has is just a new id (Hungary: separate boys' and girls' first-name
     types). Nothing lists the types by hand: they come from the bundles the build writes.
   - `nameLists` and `nameScript` (`"Latin"` or `"Greek"`: a Unicode script name; names in
     another script are dropped).
   - `wdLists` (recorded Wikidata queries, built with `labelsOf` / `taxaOf` of
     `pipeline/src/queries.ts`), `wikidataClasses`, `barePrefixes` (generic words such as
     "Jezioro" whose bare name is added too), `latinNameEndings` (give fewer endings if your
     language's adjectives end like Latin names).
   - `displayForms: true` when the folding removes accents players expect to see (Greek): the
     bundles then carry the original spelling and bots show it (OQ-204).
   - `labelScript` (BJ-435): a recorded Wikidata or Wiktionary label in another script is
     dropped (Greek: untranslated Latin labels under `el`). `skipPrefixes`: labels that start
     with an administrative word ("Δημοτική Κοινότητα …") are dropped.
   - `wiktLists` (BJ-435): seed lists recorded from Wiktionary topic categories (page titles of a
     category and its sub-categories, CC BY-SA 4.0), for everyday words where no official list
     exists; `use: 'profanity'` marks candidates for the profanity list. `profanityPolicy`:
     the policy of a profanity list built from them by `npm run profanity-list` (step 6).
     `profanityAllow`: everyday words among the candidates that are never blocked, word → why
     (Greek "βιάσου", hurry up, is a quick phrase); they go into the list's `allow`.
   - `regenerateNotes`: how lists that no command records were made (official files extracted
     by scripts kept in `pipeline/seed/<code>/scripts`); they go into the data-source README.
   - `serverData`: source, licence and migrations of the country row, library, seasons and
     profanity list (fill the migration file names as you add them in stories 1–3).
   - `sourceImports` (BJ-439): lists made from official files and APIs (a decree's annex, a
     statistics office's workbook, ESCO, Wiktionary topic categories), each with its source,
     licence, URL and a `load` function. Build them from the shared parsers
     (`pipeline/src/sources.ts`: HTML text and tables, `.xlsx` sheets, `cleanEntries`,
     `headWords`; `esco.ts`; `wiktionary-en.ts`, English Wiktionary topic categories) in a helper module `countries/<code>-sources.ts`
     (Hungary: `hu-sources.ts`). Give every list a name no other country uses (the shared tests
     select lists by name).
3. `pipeline/seed/<code>/sources.json` (provenance of the hand lists: `source`, `licence`, `url`,
   `retrieved`) and the hand lists `<list>.txt` (one entry per line, `#` comments). A list from
   another source or licence gets its own `<list>.meta.json` with the same fields.
   - Licences: CC0, CC BY 4.0 and CC BY-SA 4.0 sources may be mixed in one bundle; the bundle
     then carries the strongest one and credits every source (OQ-205). A licence that is not in
     the shared list (a statistics office's terms, "legislation, not protected by copyright") is
     defined by the country in its content module, `licences: [{ id: 'LicenseRef-…', name, url,
attribution, mergesLike }]` (see `LicenceDefinition` in `packages/content/src/licences.ts`);
     never edit `ALLOWED_LICENCES`.
4. Recorded lists and names (network): `npm run wd-lists -w @bokstavsjakt/pipeline -- <code>`,
   `npm run wikt-lists -w @bokstavsjakt/pipeline -- <code>` (when the country has `wiktLists`;
   it honours `Retry-After`, and `--replay <dir> <date>` walks saved API responses when the API
   keeps answering HTTP 429) and `npm run names -w @bokstavsjakt/pipeline -- <code>`. The runner retries a busy endpoint with
   back-off and falls back to the other endpoint (OQ-208); the endpoint that answered is in the
   list's header and `.meta.json`. Commit the `.txt`, `.meta.json` and `.counts.tsv` files.
   - Lists read from a publisher's files (a register's CSV or ZIP, an XLSX sheet, a PDF as text,
     ESCO, a Wiktionary index) are `imports` of the module: the files, their URLs, the reading
     rule (`read`, see `ImportFormat` in `pipeline/src/country.ts`) and the `meta`. Download the
     files into one folder outside the repo and run
     `npm run import -w @bokstavsjakt/pipeline -- <code> --from <folder> [--fetch]` (`--fetch`
     downloads the ESCO and Wiktionary files itself). A name list from a register is imported as
     `<list>.counts.tsv` and then made by `npm run names`. The README lists the files (BJ-427).
   - `pipeline/test/names.test.ts` lists every country's name lists: add yours there.
   - Lists from **downloaded official files** (a statistics office's code list as CSV, a
     GeoPackage, the ESCO JSON, a SPARQL result as TSV) are `fileLists` (`FileSource`: file,
     download URL, format, columns, optional row filter, split, replacements) and lists
     **derived** from other seed lists (`DerivedSource`: head words shared by at least `min`
     entries, e.g. "Učitel" from the ESCO occupations) are `fileLists` too
     (`pipeline/src/files.ts`, BJ-431). Download the files once into a directory outside the
     repository, then `npm run file-lists -w @bokstavsjakt/pipeline -- <code> --raw <dir>` writes
     each `<list>.txt` (with its rule in the header) and `<list>.meta.json`; run it after
     `wd-lists` when a derived list reads recorded lists. The README names every file and where
     it was downloaded from.
   - Lists loaded by code from official files and APIs (`sourceImports`): `npm run source-import -w @bokstavsjakt/pipeline -- <code>` (or one list,
     `<code>/<list>`). Every download goes through a cache in `pipeline/.cache/sources/<code>/`
     (not committed; `index.json` records URL and date), with a generic client name, a pause
     before each request and back-off on 429/502–504; the date in `<list>.meta.json` is the date
     of the files read. Lists derived from other seed lists come last in `sourceImports`, so run the
     Wikidata lists first. The build writes this command into the country's README.
5. The content module `packages/content/src/<code>/index.ts` exporting `content: CountryContent`
   (`packages/content/src/country.ts`). In this story a stub is enough: `categories: []`,
   `themeNames: {}`, `seasons: []`, `packs: []`, `clubDrops: []`, `schoolPacks: []`,
   `library: { title: '<Language> category library', retrieved: '<date>' }`, and your
   `licences` if any. While the registry's `defaultCategories` is empty the content tests accept
   the empty library ("content in progress"); they do require the bundles of step 7. From now on
   the app knows the country (still hidden: `enabled: false`).
6. The profanity list `packages/content/profanity/<code>.json` (copy `ro.json`: terms in skeleton
   form, `mode` word / prefix / contains, `allow` words, `meta`). Greek: profanity skeletons keep
   the tonos, so write a term both with and without it where players type both (OQ-203). A list
   built from Wiktionary candidates (`use: 'profanity'`) is written by
   `npm run profanity-list -w @bokstavsjakt/pipeline -- <code>` after the first build (it leaves
   out dictionary words and writes every term with and without accents, ς or σ); then build again.
   Hungarian: skeletons keep ö, so ö words are written with o too. A list imported under CC BY
   (Hungary's, from LDNOOBW) is credited on the licence screen by itself. A word that is also an
   ordinary entry of one of your dictionaries is not a term (the shared test "flag every listed
   term" fails for a term the `allow` list lets through).
7. Build and regenerate, in this order:
   ```bash
   npm run build -w @bokstavsjakt/pipeline      # bundles, supabase/seed/<code>/dictionary_entries.sql and README.md
   npm run gen:countries                        # new dictionary types, the content and profanity indexes
   npm run profanity -w @bokstavsjakt/content   # packages/content/data/profanity.json
   npm run licenses -w @bokstavsjakt/content    # docs/LICENSES.md
   npm run build -w @bokstavsjakt/pipeline -- --check
   ```
   The build checks the 6 MB compressed budget over all countries.
8. The profanity list on the server: `npm run country-sql -w @bokstavsjakt/content --silent -- <code> profanity --story <Code> > supabase/migrations/<timestamp>_bj_country_<code>_profanity.sql`.
9. **The data-source README** `supabase/seed/<code>/README.md` is written by the build: one row
   per bundle and per seed list with source, licence, URL, retrieval date, entry count and the
   file that loads it, the country's migrations, how to regenerate and how to apply. Rebuild after
   adding a migration so it lists it. `node scripts/check-docs.mjs` fails without it.
10. Run `npm test -w @bokstavsjakt/pipeline`, `npm test -w @bokstavsjakt/content`, and in
    `supabase/`: `npx jest tests/dictionary-parity.test.ts tests/profanity.test.ts --coverage=false`.

## Story 3 · Server: rooms, daily challenge, seasons (BJ-428 pl, BJ-432 cs, BJ-436 el, BJ-440 hu)

Goal: rooms and the daily challenge in the country, with its library and seasons.

1. **Tests first:** `supabase/tests/<code>-rooms.test.ts`: a full round in a room with
   `language: '<code>'` (letters from your pool, answers that compare by your folding, a known
   word, a custom category name checked by your profanity lists) and a daily challenge whose day
   starts at midnight in your time zone (see `romanian-rooms.test.ts`, `daily-country.test.ts`).
2. The library and seasons in content: `packages/content/src/<code>/categories.ts` (rows per
   theme, names in your language and English, `dicts`: category id → dictionary type; ids are
   `<theme>.<slug>`, reuse a shared id only for the same meaning) and
   `packages/content/src/<code>/seasons.ts` (`SeasonSource[]`; set ids must be unique across
   countries: prefix them, e.g. `pl_wigilia`). Fill them into `content` in `index.ts`. No paid
   packs at launch (OQ-70). Give seasonal categories names the library does not use ("Lánynév",
   not "Lány" again; names are unique across library and seasons) and keep names within 30
   characters, as the Romanian and Hungarian content tests check.
3. Default categories: put 8 library ids in `defaultCategories` of the registry JSON and add a
   new register migration, timed after the library migration of step 4 (so the defaults never
   name rows that are not there yet; BJ-432) (`node scripts/gen-countries.mjs --sql <code> > …_bj_country_<code>_register_2.sql`).
4. `npm run country-sql -w @bokstavsjakt/content --silent -- <code> library seasons --story <Code> > supabase/migrations/<timestamp>_bj_country_<code>_library.sql`.
   The parity tests (`romanian-rooms.test.ts` library parity and `seasons.test.ts` run for every
   country with content) compare these rows with content.
5. `npm run build -w @bokstavsjakt/pipeline` (the README lists the new migrations), `npm run
gen:countries`, then the whole SQL suite: `npm test -w supabase`.

## Story 4 · App text, web pages, store listing (BJ-429 pl, BJ-433 cs, BJ-437 el, BJ-441 hu)

Goal: players see and pick the country.

1. **Tests first:** an app test that switches to your country (Home and Settings), as
   `app/src/screens/country/thirdCountry.test.tsx` does for `qq`, but with your real country.
2. `app/src/i18n/<code>.ts`: `export const <code>: Dictionary = { … }` with exactly the keys of
   `sv.ts` and the same `{placeholders}`, and `export const <code>Meta: UiLanguageMeta` (`name`
   in the language, `locale`, `flag`, `selectable: true`, `pages: { privacy, terms }` without
   `.html`). `npm run check:i18n` checks completeness. The other countries are named in
   your language only when their registry rows have `names.<code>`; until then your players see
   their English names (changing another country's JSON needs a register migration for it, so
   leave that to a story that owns it, OQ-249).
3. `supabase/functions/_shared/push-text/<code>.ts`: `export const text: PushText = { title,
friend, body }` (copy `ro.ts`), and the quick phrases `packages/content/phrases/<code>.json`
   (every phrase id of `packages/content/src/phrases.ts` → its text; a language without the file
   shows the English phrases). Greece added the first file: create `packages/content/phrases/`
   if it is missing. Check that no phrase is blocked by your own profanity list
   (`containsProfanity(text, '<code>')`); if one is, allow the word (`profanityAllow`, story 2)
   and add a new profanity migration that deletes and re-inserts your list.
4. Web pages `web/<privacy>.html` and `web/<terms>.html` (copy the Romanian ones): `<html
lang="<code>" data-language-name="<the language's own name>">`, `<nav
data-versions="privacy|terms">`, `assets/languages.js` as a module, links to the English
   version and to the sibling page, `mailto:info@nytta-ai.se`. Add
   `scripts/__tests__/under13/<code>.json` (words that describe the under-13 path on each page
   and in the listing).
5. `docs/store/listing-<code>.md` with the headings and phrases of `store` in the registry
   (within Play's limits; `check-docs` checks them).
6. Registry JSON: `store` and `web` filled, `enabled: true`. New register migration
   (`…_bj_country_<code>_register_3.sql`, `node scripts/gen-countries.mjs --sql <code>`).
7. `npm run gen:countries`; `node scripts/check-web.mjs`; `node scripts/check-docs.mjs`; app
   tests with `--testTimeout=30000` on a slow machine.
8. Capitals: buttons and section headers are written in capitals. If your script's capitals
   differ from `toLocaleUpperCase` plus `textTransform` (Greek drops the tonos, OQ-237), extend
   `ownCapitals` and `upperCase` in `app/src/i18n/upper.ts` by script, never by language code. Fonts: the brand fonts cover Latin
   only; another script falls back to the platform font (OQ-232).

## Enabling and disabling a country

- Default: `enabled` in `packages/game-core/src/languages/<code>.json` (needs a register
  migration for the server's copy).
- Per build, without a release: remote config. In the Supabase SQL editor:
  ```sql
  update public.app_config set value = jsonb_set(value, '{country.pl}', 'true') where key = 'flags';
  -- back to the registry's default:
  update public.app_config set value = value - 'country.pl' where key = 'flags';
  ```
  The app lists a country when `flags["country.<code>"]` (else `enabled`) is true; a player who
  already has the country keeps it. The server accepts a disabled country, so its rooms and data
  stay valid (OQ-202).

## Checks before every commit

```bash
npm run gen:countries && npm run build -w @bokstavsjakt/pipeline
npm run format && npm run verify
cd supabase && npm test        # the whole SQL suite, also when verify ran it
```

`npm run verify` includes the generator check, `check-docs` (listing, data-source README, links),
`check-web` (legal pages), `check-i18n` and every test with its coverage threshold.

## Applying the migrations to the live Supabase project

Nothing is applied automatically. After the story is on `main`, an operator applies, in the
Supabase SQL editor (or the management API, ADR 0004), **in file-name order**:

1. every migration of `supabase/migrations` that the project does not have yet (yours are named
   `<timestamp>_bj_country_<code>_*.sql`; the registry migrations of BJ-425 come first:
   `20261212090000_bj_country_registry.sql` … `20261212090300_bj_country_registry_functions.sql`);
2. then `supabase/seed/<code>/dictionary_entries.sql` (one transaction that replaces only this
   country's dictionary rows; safe to run again).

The country's data-source README (`supabase/seed/<code>/README.md`) repeats this for operators.

Each story lists its migrations in its commit body with this table:

| Migration                                      | Story   | What it loads                                 |
| ---------------------------------------------- | ------- | --------------------------------------------- |
| `<timestamp>_bj_country_<code>_register.sql`   | story 1 | registry row and folding (`public.languages`) |
| `<timestamp>_bj_country_<code>_profanity.sql`  | story 2 | profanity terms and allow words               |
| `supabase/seed/<code>/dictionary_entries.sql`  | story 2 | dictionaries (seed file, applied after)       |
| `<timestamp>_bj_country_<code>_library.sql`    | story 3 | category library and seasonal sets            |
| `<timestamp>_bj_country_<code>_register_2.sql` | story 3 | default categories                            |
| `<timestamp>_bj_country_<code>_register_3.sql` | story 4 | `enabled`, store listing and web pages        |

## Extension points the registry leaves open

- A letter of the alphabet is one code point: digraphs count under their first letter (OQ-95).
- Room codes stay Latin; Greek keyboard input gets a visible error.
- Profanity skeletons use the default country's folding (OQ-203).
- SQL parameter defaults still read `'sv'` (OQ-206); always pass `lang`.
