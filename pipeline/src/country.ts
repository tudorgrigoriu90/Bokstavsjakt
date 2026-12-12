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
  /** Seed lists recorded from Wikidata. */
  readonly wdLists: readonly CountryWdList[];
  /** Seed lists made from downloaded files (official sources) or derived from other lists. */
  readonly fileLists?: readonly CountryFileList[];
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
