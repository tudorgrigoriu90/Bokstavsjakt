// What the pipeline knows about one country (BJ-425). Each country is one module,
// `countries/<code>.ts`, that exports `country: PipelineCountry`; `countries/index.gen.ts` (written
// by `npm run gen:countries`) lists them, and the shared modules derive everything from that list.
// This file imports no pipeline module, so a country module can import it without a cycle.

import type { LicenceId } from '@bokstavsjakt/content';

/**
 * A dictionary type id (`stad`, `fornamn`, or one only this country has, e.g. Hungary's boys' and
 * girls' first names). Not the closed `DictionaryType` of content: that union is generated from
 * the bundles the pipeline writes, so a country's new type exists only after its first build.
 */
export type DictId = string;

/** Dictionary → the seed lists (`seed/<code>/<list>.txt`) that make up its bundle. */
export type DictInputs = Readonly<Record<DictId, readonly string[]>>;

/**
 * The script first names are written in, what the country's keyboard types: a Unicode script
 * name as `\p{Script=…}` knows it (`Latin`, `Greek`, `Cyrillic`).
 */
export type NameScript = string;

/** A seed list generated from `seed/<code>/<list>.counts.tsv` by the `names` command. */
export interface CountryNameList {
  /** Seed list name: `seed/<code>/<list>.txt`. */
  readonly list: string;
  /** Fewest bearers (last count column) a name needs. */
  readonly min: number;
  /** Short provenance for the generated file's header. */
  readonly source: string;
}

/** A seed list recorded from Wikidata by the `wd-lists` command. */
export interface CountryWdList {
  /** Seed list name, `seed/<code>/<list>.txt`. */
  readonly list: string;
  /** What the list holds, for the header and the provenance. */
  readonly about: string;
  /** SPARQL selecting `?label` (see `queries.ts`). */
  readonly query: string;
  /**
   * Taxon lists run on QLever, a faster engine over the same Wikidata (the taxonomy walk times out
   * on the Wikidata Query Service), and drop labels that are Latin names.
   */
  readonly taxa?: boolean;
  /** The backlog story that added the list (default BJ-422). */
  readonly story?: string;
  /**
   * Also add the first word of multi-word labels when at least this many labels start with it and
   * it is not a label itself: Polish species are "noun + epithet" ("Lew afrykański") and players
   * write the noun ("Lew"). Off by default.
   */
  readonly headWords?: number;
}

/**
 * How an imported file is read (`importers/`): one format per publisher file, with the choices
 * a country makes as data. Nothing here names a country.
 */
export type ImportFormat =
  /**
   * dane.gov.pl PESEL first-name CSVs (`IMIĘ_PIERWSZE,PŁEĆ,LICZBA_WYSTĄPIEŃ`, upper case) → a counts
   * table; names are title-cased in `locale`.
   */
  | {
      readonly format: 'pesel-names';
      readonly locale: string;
      readonly minBearers: number;
      readonly minLength: number;
    }
  /** GUS TERYT SIMC (localities) ZIP: names of the localities of the given kinds (`RM`). */
  | { readonly format: 'teryt-simc'; readonly kinds: readonly string[] }
  /** GUS TERYT TERC (territorial units) ZIP: names of the units of the given kind (`NAZWA_DOD`). */
  | { readonly format: 'teryt-terc'; readonly kind: string }
  /**
   * An XLSX sheet (in a ZIP or alone), columns named by the header row: the names in the `names`
   * columns (a cell may hold several, `;` or `,` separated) of the rows whose `kind` column is one
   * of `kinds` (every row without `kind`).
   */
  | {
      readonly format: 'xlsx-names';
      readonly sheet: string;
      readonly names: readonly string[];
      readonly kind?: { readonly column: string; readonly kinds: readonly string[] };
      readonly maxWords: number;
    }
  /** Text of the KSNG list of states (`pdftotext -layout`): state names or capitals. */
  | { readonly format: 'ksng-text'; readonly part: 'states' | 'capitals' }
  /** Text of a classification of occupations (`pdftotext -raw`): six-digit code + name lines. */
  | { readonly format: 'occupation-codes-text'; readonly maxWords: number }
  /** ESCO occupations (`esco` download): labels in one language, the BJ-420 rule. */
  | {
      readonly format: 'esco-occupations';
      readonly language: string;
      readonly maxWords: number;
      readonly maxChars: number;
    }
  /**
   * Links of one Wiktionary index page (`wiktionary` download). `words` drops links that are not
   * members (the index's own head word, generic words); `adjectives: false` drops one-word
   * adjectives and verbs.
   */
  | {
      readonly format: 'wiktionary-index';
      readonly page: string;
      readonly words?: readonly string[];
      readonly adjectives: boolean;
      readonly maxWords: number;
    };

/** One file an import reads, from the download folder given to `import --from`. */
export interface ImportFile {
  /** File name in the download folder. */
  readonly name: string;
  /** Where the publisher offers it. */
  readonly url: string;
  /** What to do when a plain download is not enough (a form to submit, a converter to run). */
  readonly how?: string;
  /**
   * The file is an API download that `import --fetch` makes itself: ESCO occupations of a
   * language, or the links of Wiktionary index pages (every import that reads the file adds its
   * page).
   */
  readonly api?:
    | { readonly kind: 'esco'; readonly language: string }
    | { readonly kind: 'wiktionary'; readonly site: string };
}

/**
 * A seed list imported from files a publisher offers (BJ-427): the official registers and
 * classifications of a country. `npm run import -w @bokstavsjakt/pipeline -- <code> --from <dir>`
 * writes `seed/<code>/<list>.txt` (or `<list>.counts.tsv` for a counts table, which the `names`
 * command turns into the list) and `<list>.meta.json`.
 */
export interface CountryImport {
  readonly list: string;
  /** What the list holds, for the header. */
  readonly about: string;
  /** The files it reads, in the order the format expects them. */
  readonly files: readonly ImportFile[];
  readonly read: ImportFormat;
  /** Provenance written to `<list>.meta.json`: the publisher, the licence, the date of the files. */
  readonly meta: {
    readonly source: string;
    readonly licence: LicenceId;
    readonly url: string;
    readonly retrieved: string;
  };
  /** The backlog story that added the list. */
  readonly story: string;
}

/**
 * A condition on one column of a downloaded table: the cell is one of the values, or matches the
 * regular expression (case-insensitive).
 */
export type RowFilter = Readonly<Record<string, readonly string[] | { readonly pattern: string }>>;

/** A downloaded file a seed list is read from (`files.ts`). */
export interface FileSource {
  readonly kind: 'file';
  /** Path below the download directory, e.g. `czso/cis43.csv`. */
  readonly file: string;
  /** Where the file is downloaded from (written into the list's header and the README). */
  readonly download: string;
  /** CSV with a header, a SPARQL TSV answer, a JSON array of objects, or an SQLite table. */
  readonly format: 'csv' | 'sparql-tsv' | 'json' | 'sqlite';
  /** The table of an SQLite file (a GeoPackage). */
  readonly table?: string;
  /** Columns that hold names; a JSON array cell gives each element. */
  readonly columns: readonly string[];
  /** Rows to keep (default every row). */
  readonly where?: RowFilter;
  /** A regular expression that splits a cell holding several names (`[;,]`, `/`). */
  readonly split?: string;
  /** `[pattern, replacement]` pairs applied to each name in turn ("Jihočeský kraj" → "Jihočeský"). */
  readonly replace?: readonly (readonly [string, string])[];
  /** Upper-case the first letter (ESCO labels are written in lower case). */
  readonly capitalise?: boolean;
}

/**
 * A list derived from other seed lists of the country: the first words that at least `min`
 * entries of several words share ("Učitel" of "Učitel základní školy", "Kos" of "Kos černý").
 */
export interface DerivedSource {
  readonly kind: 'derived';
  /** Seed lists of the country it is derived from (recorded before it). */
  readonly from: readonly string[];
  readonly min: number;
  /** Only entries of exactly this many words count (default any number above one). */
  readonly words?: number;
  /** Endings that mark a word as no noun (Czech adjectives end in -ý, -á, -í …). */
  readonly notEndings?: readonly string[];
  /** Head words left out by name, each with its reason in the country module ("Business"). */
  readonly except?: readonly string[];
}

/** A seed list made from downloaded files by the `file-lists` command (BJ-431). */
export interface CountryFileList {
  /** Seed list name, `seed/<code>/<list>.txt`. */
  readonly list: string;
  /** What the list holds, for its header. */
  readonly about: string;
  readonly source: FileSource | DerivedSource;
  /** Provenance written to `<list>.meta.json`; `retrieved` is the day the file was downloaded. */
  readonly meta: {
    readonly source: string;
    readonly licence: LicenceId;
    readonly url: string | null;
    readonly retrieved: string;
  };
  /** Most words in a name (default 4). */
  readonly maxWords?: number;
  /** Most characters in a name (default no limit). */
  readonly maxLength?: number;
  /** The backlog story that added the list (default BJ-431). */
  readonly story?: string;
}

/**
 * A seed list recorded from a Wiktionary topic category by the `wikt-lists` command (BJ-435):
 * the page titles of the category and its sub-categories, in the Wiktionary of the country's
 * language. Wiktionary text is CC BY-SA 4.0.
 */
export interface CountryWiktList {
  /** Seed list name, `seed/<code>/<list>.txt`. */
  readonly list: string;
  /** What the list holds, for the header and the provenance. */
  readonly about: string;
  /** Full category title, e.g. "Κατηγορία:Φρούτα (νέα ελληνικά)". */
  readonly category: string;
  /** How many levels of sub-categories are read (default 2). */
  readonly depth?: number;
  /** The backlog story that added the list (default BJ-435). */
  readonly story?: string;
  /**
   * `profanity`: candidates for the country's profanity list (`packages/content/profanity`),
   * not an input of a dictionary. Default: a dictionary input.
   */
  readonly use?: 'profanity';
}

/** What the loader of an imported list may use (`source-imports.ts`). */
export interface ImportContext {
  /**
   * The bytes behind a URL: from the source cache (`pipeline/.cache/sources/<code>/`), else
   * downloaded once, politely and with back-off. `valid` rejects an answer that is an error page
   * in disguise (it is retried and never cached).
   */
  readonly get: (url: string, valid?: (bytes: Buffer) => boolean) => Promise<Buffer>;
  /** The entries of a seed list of the same country (for a list derived from others). */
  readonly seed: (list: string) => readonly string[];
}

/**
 * A seed list imported from an official file or API (a statistics office's workbook, the text of
 * a law, ESCO, Wiktionary) by the `source-import` command (BJ-439). The loader is the recorded recipe:
 * the same sources give the same list.
 */
export interface CountrySourceImport {
  /** Seed list name, `seed/<code>/<list>.txt`. */
  readonly list: string;
  /** What the list holds, for the header. */
  readonly about: string;
  /** Provenance for `<list>.meta.json`; the retrieval date is the one of the files read. */
  readonly source: string;
  readonly licence: LicenceId;
  readonly url: string | null;
  /** The backlog story that added the list. */
  readonly story: string;
  /** Reads the sources and returns the entries, cleaned. */
  readonly load: (ctx: ImportContext) => Promise<readonly string[]>;
}

/** The data a country's migrations load, besides the dictionaries. */
export const SERVER_DATA_KINDS = ['country', 'library', 'seasons', 'profanity'] as const;
export type ServerDataKind = (typeof SERVER_DATA_KINDS)[number];

/** Where one kind of server data comes from and which migrations load it. */
export interface ServerData {
  /** Source or publisher, e.g. "Kubi project (authored in packages/content/src/sv/categories.ts)". */
  readonly source: string;
  readonly licence: LicenceId;
  /** File names in `supabase/migrations`, in the order they are applied; empty when none yet. */
  readonly migrations: readonly string[];
}

export interface PipelineCountry {
  /** The language's English name, for provenance text: "Wikidata (Swedish labels via SPARQL)". */
  readonly languageName: string;
  /** Which seed lists make up each dictionary bundle of the country. */
  readonly inputs: DictInputs;
  /** First-name lists built from recorded bearer counts. */
  readonly nameLists: readonly CountryNameList[];
  /** Script a first name must be written in to ship (default Latin). */
  readonly nameScript?: NameScript;
  /**
   * Script a recorded Wikidata or Wiktionary label must be written in to ship (Greek: drop the
   * untranslated Latin labels under `el`); default: no script filter.
   */
  readonly labelScript?: NameScript;
  /** Seed lists recorded from Wikidata. */
  readonly wdLists: readonly CountryWdList[];
  /** Seed lists imported from publishers' files (official registers); none by default. */
  readonly imports?: readonly CountryImport[];
  /** Seed lists made from downloaded files (official sources) or derived from other lists. */
  readonly fileLists?: readonly CountryFileList[];
  /** Seed lists recorded from Wiktionary topic categories (default none). */
  readonly wiktLists?: readonly CountryWiktList[];
  /**
   * The policy text of a profanity list built from `use: 'profanity'` Wiktionary lists by
   * `npm run profanity-list` (src/profanity.ts); none when the list is written by hand.
   */
  readonly profanityPolicy?: string;
  /**
   * Everyday words among the profanity candidates that are never blocked, word → why (Greek
   * "βιάσου", hurry up, is a quick phrase). They go into the list's `allow`. None by default.
   */
  readonly profanityAllow?: Readonly<Record<string, string>>;
  /**
   * Words that start a Wikidata label which is not a name a player writes (administrative units
   * such as "Δημοτική Κοινότητα …"); such labels are dropped. None by default.
   */
  readonly skipPrefixes?: readonly string[];
  /**
   * How the lists that no command records were made (official files extracted by hand or by a
   * script kept in `seed/<code>/`), one markdown paragraph each, for the data-source README.
   */
  readonly regenerateNotes?: readonly string[];
  /**
   * Seed lists imported from official files and APIs, in the order they run (a list derived from
   * others comes after them); none by default.
   */
  readonly sourceImports?: readonly CountrySourceImport[];
  /** Instance-of classes whose labels the optional `fetch-wikidata` step adds to a dictionary. */
  readonly wikidataClasses: DictInputs;
  /**
   * Generic words that start a Wikidata label and that players leave out ("Lacul Sevan" → also
   * "Sevan"); none by default.
   */
  readonly barePrefixes?: readonly string[];
  /**
   * Endings of the second word that mark a two-word label of a taxon list as a Latin name
   * ("Gallus lafayetii") rather than a name in the country's language. Default
   * `LATIN_NAME_ENDINGS` (queries.ts); give fewer where the language's own words end the same way.
   */
  readonly latinNameEndings?: readonly string[];
  /**
   * Ship the original spelling next to each normalised entry whose accents the folding removes
   * (`display` in the bundle), so bots and lists show "Βόλος", not "βολοσ". Off by default: the
   * Swedish and Romanian bundles stay as they are.
   */
  readonly displayForms?: boolean;
  /** Category library, seasonal sets, profanity list and the country row: source and migrations. */
  readonly serverData: Readonly<Record<ServerDataKind, ServerData>>;
}

/**
 * The lists a command line names: a country (`pl`), a list (`wd-sport`, in every country that has
 * it) or both (`pl/wd-sport`). No names selects every list.
 */
export function selectLists<T extends { readonly lang: string; readonly list: string }>(
  lists: readonly T[],
  only: readonly string[],
): T[] {
  if (only.length === 0) return [...lists];
  return lists.filter(
    (l) => only.includes(l.lang) || only.includes(l.list) || only.includes(`${l.lang}/${l.list}`),
  );
}
