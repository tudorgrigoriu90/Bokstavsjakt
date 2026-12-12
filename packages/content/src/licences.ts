/**
 * Licence tracking for every piece of content we ship (LEG-5, CNT-3, BJ-121).
 *
 * Each content bundle carries `BundleMeta`; `LICENCE_ENTRIES` (see `licence-data.ts`) is the single
 * list the app's licence screen and the generated `docs/LICENSES.md` both read.
 */

import { COUNTRY_CONTENT } from './countries.gen';
import type { CountryContent } from './country';

/**
 * SPDX ids every country may ship. `LicenseRef-Original` = original work owned by the project.
 * A country that needs another licence (a statistics office's terms, "legislation, not protected
 * by copyright") does not edit this list: it defines the licence in its own content module
 * (`CountryContent.licences`, see `LicenceDefinition`).
 */
export const ALLOWED_LICENCES = [
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'OFL-1.1',
  'Unicode-3.0',
  'MIT',
  'Apache-2.0',
  'LicenseRef-Original',
] as const;

type SharedLicenceId = (typeof ALLOWED_LICENCES)[number];

/** A shared id, or one a country defines (checked against the registry when data is read). */
export type LicenceId = SharedLicenceId | (string & {});

/** A licence one country needs, defined in `src/<code>/index.ts` (`CountryContent.licences`). */
export interface LicenceDefinition {
  /** SPDX id, or `LicenseRef-<Name>` for terms without one, e.g. `LicenseRef-KSH`. */
  readonly id: string;
  /** Name shown on the licence screen and in docs/LICENSES.md. */
  readonly name: string;
  /** Where the terms can be read (https), or null when there is no page. */
  readonly url: string | null;
  /**
   * The notice the terms ask for, shown with every item under the licence; null when they ask for
   * none.
   */
  readonly attribution: string | null;
  /**
   * How data under these terms combines with other data in one bundle (pipeline `mergeMeta`): like
   * CC0 (no conditions), like CC BY (credit), like CC BY-SA (credit and share alike), or null:
   * never merged with another licence.
   */
  readonly mergesLike: 'CC0-1.0' | 'CC-BY-4.0' | 'CC-BY-SA-4.0' | null;
}

/** The licences data may carry: the shared ids plus the ones countries define. */
export interface LicenceRegistry {
  /** Shared ids, then the countries' own in id order. */
  readonly ids: readonly string[];
  /** The countries' own licences, in id order. */
  readonly definitions: readonly LicenceDefinition[];
  /** A country's own licence; undefined for a shared or unknown id. */
  definition(id: string): LicenceDefinition | undefined;
}

const SPDX_ID = /^[A-Za-z0-9][A-Za-z0-9.+-]*$/;

/**
 * Builds a registry from the countries' definitions. Two countries may define the same licence
 * when their definitions are identical; a definition may not replace a shared id.
 */
export function licenceRegistry(definitions: readonly LicenceDefinition[]): LicenceRegistry {
  const byId = new Map<string, LicenceDefinition>();
  for (const def of definitions) {
    const where = `licence definition ${JSON.stringify(def.id)}`;
    if (!SPDX_ID.test(def.id)) throw new LicenceError(`${where}: invalid id`);
    if ((ALLOWED_LICENCES as readonly string[]).includes(def.id)) {
      throw new LicenceError(`${where}: is a shared licence and cannot be redefined`);
    }
    if (def.name.trim() === '') throw new LicenceError(`${where}: name must not be empty`);
    if (def.url !== null && !def.url.startsWith('https://')) {
      throw new LicenceError(`${where}: url must be an https URL or null`);
    }
    if (def.attribution !== null && def.attribution.trim() === '') {
      throw new LicenceError(`${where}: attribution must be text or null`);
    }
    const known = byId.get(def.id);
    if (known && JSON.stringify(known) !== JSON.stringify(def)) {
      throw new LicenceError(`${where}: two countries define it differently`);
    }
    byId.set(def.id, def);
  }
  const own = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1)); // ids are unique
  return {
    ids: [...ALLOWED_LICENCES, ...own.map((d) => d.id)],
    definitions: own,
    definition: (id) => byId.get(id),
  };
}

const LICENCE_LABELS: Record<SharedLicenceId, string> = {
  'CC0-1.0': 'CC0 1.0 (public domain dedication)',
  'CC-BY-4.0': 'CC BY 4.0',
  'CC-BY-SA-4.0': 'CC BY-SA 4.0',
  'OFL-1.1': 'SIL Open Font License 1.1',
  'Unicode-3.0': 'Unicode License v3',
  MIT: 'MIT',
  'Apache-2.0': 'Apache 2.0',
  'LicenseRef-Original': 'Original work, owned by the Kubi project',
};

/** Licences whose terms require attribution or share-alike text next to the item. */
const NEEDS_OBLIGATIONS: readonly LicenceId[] = ['CC-BY-4.0', 'CC-BY-SA-4.0'];

/** Metadata every content bundle carries (CNT-3). */
export interface BundleMeta {
  source: string;
  licence: LicenceId;
  url: string | null;
  /** ISO date (YYYY-MM-DD) the data was retrieved or authored. */
  retrieved: string;
  count: number;
}

export type LicenceKind = 'font' | 'avatar' | 'sound' | 'dictionary' | 'content' | 'software';

export interface LicenceEntry {
  /** Stable id, lower-case, e.g. `font.rubik`, `dict.sv.stad`. */
  id: string;
  kind: LicenceKind;
  title: string;
  source: string;
  licence: LicenceId;
  url: string | null;
  retrieved: string;
  count: number | null;
  status: 'shipped' | 'planned';
  /** Attribution / share-alike text that must be shown next to the item. */
  obligations?: string;
}

export class LicenceError extends Error {
  override readonly name = 'LicenceError';
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ENTRY_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

function isIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return d.toISOString().slice(0, 10) === value;
}

/** The shared licences plus the ones the countries of this build define. */
export const LICENCES: LicenceRegistry = licenceRegistry(
  Object.values(COUNTRY_CONTENT).flatMap((content: CountryContent) => content.licences ?? []),
);

/** True when items under the licence must show attribution or share-alike text. */
export const needsObligations = (licence: LicenceId, registry = LICENCES): boolean =>
  NEEDS_OBLIGATIONS.includes(licence) ||
  (registry.definition(licence)?.attribution ?? null) !== null;

/** The licence's name for people: a shared label, a country's name for it, else the id. */
export const licenceLabel = (licence: LicenceId, registry = LICENCES): string =>
  Object.hasOwn(LICENCE_LABELS, licence)
    ? LICENCE_LABELS[licence as SharedLicenceId]
    : (registry.definition(licence)?.name ?? licence);

/**
 * An entry with the notice its licence asks for: a country-defined licence's `attribution` leads
 * the entry's obligations. Entries under shared licences are returned as they are.
 */
export function withLicenceTerms(entry: LicenceEntry, registry = LICENCES): LicenceEntry {
  const terms = registry.definition(entry.licence)?.attribution ?? null;
  if (terms === null) return entry;
  return { ...entry, obligations: entry.obligations ? `${terms} ${entry.obligations}` : terms };
}

function checkCommon(
  where: string,
  fields: { source: unknown; licence: unknown; url: unknown; retrieved: unknown },
  registry: LicenceRegistry,
): void {
  if (typeof fields.source !== 'string' || fields.source.trim() === '') {
    throw new LicenceError(`${where}: source must be a non-empty string`);
  }
  if (typeof fields.licence !== 'string' || !registry.ids.includes(fields.licence)) {
    throw new LicenceError(
      `${where}: licence ${JSON.stringify(fields.licence)} is not on the allow-list`,
    );
  }
  if (
    fields.url !== null &&
    (typeof fields.url !== 'string' || !fields.url.startsWith('https://'))
  ) {
    throw new LicenceError(`${where}: url must be an https URL or null`);
  }
  if (typeof fields.retrieved !== 'string' || !isIsoDate(fields.retrieved)) {
    throw new LicenceError(`${where}: retrieved must be an ISO date (YYYY-MM-DD)`);
  }
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Validates untrusted bundle metadata (e.g. parsed JSON) and returns it typed. */
export function validateBundleMeta(
  value: unknown,
  bundle: string,
  registry = LICENCES,
): BundleMeta {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new LicenceError(`${bundle}: metadata must be an object`);
  }
  const v = value as Record<string, unknown>;
  checkCommon(
    bundle,
    { source: v.source, licence: v.licence, url: v.url, retrieved: v.retrieved },
    registry,
  );
  if (!isCount(v.count)) {
    throw new LicenceError(`${bundle}: count must be a non-negative integer`);
  }
  return {
    source: v.source as string,
    licence: v.licence as LicenceId,
    url: v.url as string | null,
    retrieved: v.retrieved as string,
    count: v.count,
  };
}

export function validateLicenceEntry(entry: LicenceEntry, registry = LICENCES): void {
  const where = `licence entry ${JSON.stringify(entry.id)}`;
  if (!ENTRY_ID.test(entry.id)) throw new LicenceError(`${where}: invalid id`);
  if (entry.title.trim() === '') throw new LicenceError(`${where}: title must not be empty`);
  checkCommon(where, entry, registry);
  if (entry.count !== null && !isCount(entry.count)) {
    throw new LicenceError(`${where}: count must be a non-negative integer or null`);
  }
  if (needsObligations(entry.licence, registry) && !entry.obligations?.trim()) {
    throw new LicenceError(`${where}: ${entry.licence} requires stated obligations`);
  }
}

const KIND_ORDER: readonly LicenceKind[] = [
  'font',
  'avatar',
  'sound',
  'content',
  'dictionary',
  'software',
];
const KIND_HEADINGS: Record<LicenceKind, string> = {
  font: 'Fonts',
  avatar: 'Avatars',
  sound: 'Sounds',
  content: 'Game content',
  dictionary: 'Dictionaries',
  software: 'Software',
};

/** Renders `docs/LICENSES.md`. Output depends only on the entries (no clock), so CI can diff it. */
export function renderLicensesMd(entries: readonly LicenceEntry[], registry = LICENCES): string {
  const seen = new Set<string>();
  for (const entry of entries) {
    validateLicenceEntry(entry, registry);
    if (seen.has(entry.id)) throw new LicenceError(`duplicate licence entry id ${entry.id}`);
    seen.add(entry.id);
  }
  const lines: string[] = [
    '# Third-party and content licences',
    '',
    '<!-- Generated by `npm run licenses -w @bokstavsjakt/content` from packages/content. Do not edit. -->',
    '',
    'Every asset and data bundle that ships in Kubi is listed here with its source, licence,',
    'retrieval date and item count (LEG-5, CNT-3). Allowed licences: ' +
      registry.ids.map((l) => `\`${l}\``).join(', ') +
      '.',
  ];
  for (const kind of KIND_ORDER) {
    const group = entries.filter((e) => e.kind === kind).sort((a, b) => (a.id < b.id ? -1 : 1)); // ids are unique (checked above)
    if (group.length === 0) continue;
    lines.push('', `## ${KIND_HEADINGS[kind]}`);
    for (const e of group) {
      lines.push(
        '',
        `### ${e.title}`,
        '',
        `- **Id:** \`${e.id}\``,
        `- **Licence:** ${licenceLabel(e.licence, registry)} (\`${e.licence}\`)`,
        `- **Source:** ${e.source}`,
        `- **URL:** ${e.url ?? 'n/a'}`,
        `- **Retrieved:** ${e.retrieved}`,
        `- **Items:** ${e.count ?? 'n/a'}`,
        `- **Status:** ${e.status === 'shipped' ? 'shipped' : 'planned (not shipped yet)'}`,
      );
      if (e.obligations) lines.push(`- **Obligations:** ${e.obligations}`);
    }
  }
  if (registry.definitions.length > 0) lines.push('', '## Licences defined by a country');
  for (const def of registry.definitions) {
    lines.push(
      '',
      `### ${def.name}`,
      '',
      `- **Id:** \`${def.id}\``,
      `- **URL:** ${def.url ?? 'n/a'}`,
      `- **Attribution:** ${def.attribution ?? 'none required'}`,
      `- **Combined with other data:** ${def.mergesLike === null ? 'never' : `like \`${def.mergesLike}\``}`,
    );
  }
  return lines.join('\n') + '\n';
}
