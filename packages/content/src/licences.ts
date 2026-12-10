/**
 * Licence tracking for every piece of content we ship (LEG-5, CNT-3, BJ-121).
 *
 * Each content bundle carries `BundleMeta`; `LICENCE_ENTRIES` (see `licence-data.ts`) is the single
 * list the app's licence screen and the generated `docs/LICENSES.md` both read.
 */

/** SPDX ids we may ship. `LicenseRef-Original` = original work owned by the project. */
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

export type LicenceId = (typeof ALLOWED_LICENCES)[number];

const LICENCE_LABELS: Record<LicenceId, string> = {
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

export const needsObligations = (licence: LicenceId): boolean =>
  NEEDS_OBLIGATIONS.includes(licence);
export const licenceLabel = (licence: LicenceId): string => LICENCE_LABELS[licence];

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

function isAllowedLicence(value: unknown): value is LicenceId {
  return typeof value === 'string' && (ALLOWED_LICENCES as readonly string[]).includes(value);
}

function checkCommon(
  where: string,
  fields: { source: unknown; licence: unknown; url: unknown; retrieved: unknown },
): void {
  if (typeof fields.source !== 'string' || fields.source.trim() === '') {
    throw new LicenceError(`${where}: source must be a non-empty string`);
  }
  if (!isAllowedLicence(fields.licence)) {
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
export function validateBundleMeta(value: unknown, bundle: string): BundleMeta {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new LicenceError(`${bundle}: metadata must be an object`);
  }
  const v = value as Record<string, unknown>;
  checkCommon(bundle, { source: v.source, licence: v.licence, url: v.url, retrieved: v.retrieved });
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

export function validateLicenceEntry(entry: LicenceEntry): void {
  const where = `licence entry ${JSON.stringify(entry.id)}`;
  if (!ENTRY_ID.test(entry.id)) throw new LicenceError(`${where}: invalid id`);
  if (entry.title.trim() === '') throw new LicenceError(`${where}: title must not be empty`);
  checkCommon(where, entry);
  if (entry.count !== null && !isCount(entry.count)) {
    throw new LicenceError(`${where}: count must be a non-negative integer or null`);
  }
  if (NEEDS_OBLIGATIONS.includes(entry.licence) && !entry.obligations?.trim()) {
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
export function renderLicensesMd(entries: readonly LicenceEntry[]): string {
  const seen = new Set<string>();
  for (const entry of entries) {
    validateLicenceEntry(entry);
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
      ALLOWED_LICENCES.map((l) => `\`${l}\``).join(', ') +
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
        `- **Licence:** ${LICENCE_LABELS[e.licence]} (\`${e.licence}\`)`,
        `- **Source:** ${e.source}`,
        `- **URL:** ${e.url ?? 'n/a'}`,
        `- **Retrieved:** ${e.retrieved}`,
        `- **Items:** ${e.count ?? 'n/a'}`,
        `- **Status:** ${e.status === 'shipped' ? 'shipped' : 'planned (not shipped yet)'}`,
      );
      if (e.obligations) lines.push(`- **Obligations:** ${e.obligations}`);
    }
  }
  return lines.join('\n') + '\n';
}
