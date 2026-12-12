import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOWED_LICENCES,
  CONTENT_LANGS,
  LICENCES,
  LICENCE_ENTRIES,
  LicenceError,
  countryContent,
  licenceLabel,
  licenceRegistry,
  renderLicensesMd,
  validateBundleMeta,
  validateLicenceEntry,
  withLicenceTerms,
  type LicenceDefinition,
  type LicenceEntry,
} from '../src';

const base: LicenceEntry = {
  id: 'fixture.font',
  kind: 'font',
  title: 'Fixture Sans',
  source: 'Fixture Foundry',
  licence: 'OFL-1.1',
  url: 'https://example.org/fixture',
  retrieved: '2026-12-01',
  count: null,
  status: 'shipped',
};

describe('validateLicenceEntry', () => {
  it('accepts a complete entry with an allowed licence', () => {
    expect(() => validateLicenceEntry(base)).not.toThrow();
  });

  it.each([
    ['unknown licence', { licence: 'GPL-3.0' }, /not on the allow-list/],
    ['missing licence', { licence: '' }, /not on the allow-list/],
    ['bad date', { retrieved: '01/12/2026' }, /retrieved/],
    ['impossible date', { retrieved: '2026-02-30' }, /retrieved/],
    ['negative count', { count: -1 }, /count/],
    ['fractional count', { count: 1.5 }, /count/],
    ['empty source', { source: ' ' }, /source/],
    ['empty title', { title: '' }, /title/],
    ['bad id', { id: 'Bad Id' }, /id/],
    ['non-https url', { url: 'ftp://example.org' }, /url/],
  ])('rejects %s', (_name, patch, message) => {
    const entry = { ...base, ...patch } as LicenceEntry;
    expect(() => validateLicenceEntry(entry)).toThrow(LicenceError);
    expect(() => validateLicenceEntry(entry)).toThrow(message);
  });

  it('requires stated obligations for attribution and share-alike licences', () => {
    for (const licence of ['CC-BY-4.0', 'CC-BY-SA-4.0'] as const) {
      expect(() => validateLicenceEntry({ ...base, licence })).toThrow(/obligations/);
      expect(() =>
        validateLicenceEntry({ ...base, licence, obligations: 'Attribute X; share alike.' }),
      ).not.toThrow();
    }
  });

  it('allows a null url for project-owned content', () => {
    expect(() =>
      validateLicenceEntry({ ...base, licence: 'LicenseRef-Original', url: null }),
    ).not.toThrow();
  });
});

describe('validateBundleMeta', () => {
  const meta = {
    source: 'Bokstavsjakt seed list',
    licence: 'CC0-1.0',
    url: null,
    retrieved: '2026-12-01',
    count: 3,
  };

  it('returns typed metadata for valid input', () => {
    expect(validateBundleMeta(meta, 'sv/stad')).toEqual(meta);
  });

  it.each([
    ['not an object', null],
    ['array', []],
    ['missing licence', { ...meta, licence: undefined }],
    ['licence not allowed', { ...meta, licence: 'proprietary' }],
    ['count missing', { ...meta, count: undefined }],
    ['source not a string', { ...meta, source: 3 }],
    ['url not a string', { ...meta, url: 3 }],
    ['retrieved not a string', { ...meta, retrieved: 20261201 }],
  ])('rejects %s and names the bundle', (_name, value) => {
    expect(() => validateBundleMeta(value, 'sv/stad')).toThrow(/sv\/stad/);
  });
});

describe('renderLicensesMd', () => {
  it('is deterministic and independent of input order', () => {
    const avatar: LicenceEntry = { ...base, id: 'fixture.avatar', kind: 'avatar', title: 'A' };
    const font2: LicenceEntry = { ...base, id: 'fixture.afont', title: 'B' };
    const md = renderLicensesMd([base, avatar, font2]);
    expect(renderLicensesMd([font2, avatar, base])).toBe(md);
    expect(md.indexOf('### B')).toBeLessThan(md.indexOf('### Fixture Sans'));
  });

  it('lists each entry with licence, source, count and obligations', () => {
    const md = renderLicensesMd([
      { ...base, count: 12, licence: 'CC-BY-SA-4.0', obligations: 'Share alike.' },
      { ...base, id: 'fixture.sound', kind: 'sound', status: 'planned', url: null },
    ]);
    expect(md).toContain('# Third-party and content licences');
    expect(md).toContain('### Fixture Sans');
    expect(md).toContain('- **Licence:** CC BY-SA 4.0 (`CC-BY-SA-4.0`)');
    expect(md).toContain('- **Items:** 12');
    expect(md).toContain('- **Obligations:** Share alike.');
    expect(md).toContain('- **Status:** planned (not shipped yet)');
    expect(md).toContain('- **URL:** n/a');
    expect(md.endsWith('\n')).toBe(true);
  });

  it('refuses to render an invalid entry', () => {
    expect(() =>
      renderLicensesMd([{ ...base, licence: 'WTFPL' } as unknown as LicenceEntry]),
    ).toThrow(LicenceError);
  });

  it('refuses duplicate ids', () => {
    expect(() => renderLicensesMd([base, base])).toThrow(/duplicate/);
  });
});

describe('licences a country defines for itself (BJ-425)', () => {
  // What a country puts in `licences` of its `src/<code>/index.ts`.
  const ksh: LicenceDefinition = {
    id: 'LicenseRef-KSH',
    name: 'KSH terms of use (attribution)',
    url: 'https://www.ksh.hu/copyright',
    attribution: 'Source: Hungarian Central Statistical Office (KSH).',
    mergesLike: 'CC-BY-4.0',
  };
  const law: LicenceDefinition = {
    id: 'LicenseRef-HU-Legislation',
    name: 'Hungarian legislation (not protected by copyright)',
    url: null,
    attribution: null,
    mergesLike: 'CC0-1.0',
  };
  const registry = licenceRegistry([ksh, law, ksh]);
  const meta = { source: 'KSH', licence: ksh.id, url: null, retrieved: '2026-12-11', count: 3 };

  it('adds the ids after the shared list, which nobody edits', () => {
    expect(registry.ids).toEqual([...ALLOWED_LICENCES, 'LicenseRef-HU-Legislation', ksh.id]);
    expect(registry.definitions).toEqual([law, ksh]);
    // Sorted by id whatever the order the countries come in.
    expect(licenceRegistry([law, ksh]).definitions).toEqual([law, ksh]);
    expect(registry.definition(ksh.id)).toBe(ksh);
    expect(registry.definition('CC0-1.0')).toBeUndefined();
  });

  it('makes the id valid in bundle metadata and licence entries, in that registry only', () => {
    expect(validateBundleMeta(meta, 'hu/fiunev', registry)).toEqual(meta);
    expect(() => validateBundleMeta(meta, 'hu/fiunev')).toThrow(/not on the allow-list/);
    const entry = { ...base, licence: ksh.id };
    expect(() => validateLicenceEntry(entry, registry)).toThrow(/obligations/);
    expect(() => validateLicenceEntry(withLicenceTerms(entry, registry), registry)).not.toThrow();
    expect(() => validateLicenceEntry({ ...base, licence: law.id }, registry)).not.toThrow();
    expect(() => validateLicenceEntry(entry)).toThrow(/not on the allow-list/);
  });

  it('names the licence and puts its attribution before the obligations of an entry', () => {
    expect(licenceLabel(ksh.id, registry)).toBe('KSH terms of use (attribution)');
    expect(licenceLabel('CC-BY-4.0', registry)).toBe('CC BY 4.0');
    expect(licenceLabel('LicenseRef-Unknown', registry)).toBe('LicenseRef-Unknown');
    expect(licenceLabel('toString')).toBe('toString');
    const entry = { ...base, licence: ksh.id };
    expect(withLicenceTerms(entry, registry).obligations).toBe(ksh.attribution);
    expect(withLicenceTerms({ ...entry, obligations: 'Credit: KSH.' }, registry).obligations).toBe(
      'Source: Hungarian Central Statistical Office (KSH). Credit: KSH.',
    );
    const free = { ...base, licence: law.id };
    expect(withLicenceTerms(free, registry)).toBe(free);
    expect(withLicenceTerms(base, registry)).toBe(base);
  });

  it('lists the licences in docs/LICENSES.md', () => {
    const md = renderLicensesMd(
      [withLicenceTerms({ ...base, licence: ksh.id, count: 3 }, registry)],
      registry,
    );
    expect(md).toContain('`LicenseRef-Original`, `LicenseRef-HU-Legislation`, `LicenseRef-KSH`.');
    expect(md).toContain('- **Licence:** KSH terms of use (attribution) (`LicenseRef-KSH`)');
    expect(md).toContain('- **Obligations:** Source: Hungarian Central Statistical Office (KSH).');
    expect(md).toContain(
      [
        '## Licences defined by a country',
        '',
        '### Hungarian legislation (not protected by copyright)',
        '',
        '- **Id:** `LicenseRef-HU-Legislation`',
        '- **URL:** n/a',
        '- **Attribution:** none required',
        '- **Combined with other data:** like `CC0-1.0`',
        '',
        '### KSH terms of use (attribution)',
        '',
        '- **Id:** `LicenseRef-KSH`',
        '- **URL:** https://www.ksh.hu/copyright',
        '- **Attribution:** Source: Hungarian Central Statistical Office (KSH).',
        '- **Combined with other data:** like `CC-BY-4.0`',
        '',
      ].join('\n'),
    );
    const alone = licenceRegistry([{ ...ksh, mergesLike: null }]);
    expect(renderLicensesMd([], alone)).toContain('- **Combined with other data:** never');
    // Without country licences (Greece and Hungary define some, BJ-435, BJ-439) the section is left out.
    expect(renderLicensesMd([base], licenceRegistry([]))).not.toContain(
      'Licences defined by a country',
    );
  });

  it.each([
    ['an id that is not an SPDX id', { id: 'KSH terms' }, /invalid id/],
    ['a shared id', { id: 'CC-BY-4.0' }, /shared licence/],
    ['an empty name', { name: ' ' }, /name/],
    ['a url that is not https', { url: 'http://www.ksh.hu' }, /url/],
    ['an empty attribution', { attribution: ' ' }, /attribution/],
  ])('rejects %s', (_name, patch, message) => {
    expect(() => licenceRegistry([{ ...ksh, ...patch }])).toThrow(LicenceError);
    expect(() => licenceRegistry([{ ...ksh, ...patch }])).toThrow(message);
  });

  it('lets two countries share a definition but not disagree about it', () => {
    expect(licenceRegistry([ksh, { ...ksh }]).definitions).toEqual([ksh]);
    expect(() => licenceRegistry([ksh, { ...ksh, name: 'Other' }])).toThrow(/differently/);
  });

  it('the build registry is the shared list plus what the content countries define', () => {
    const own = CONTENT_LANGS.flatMap((lang) => countryContent(lang).licences ?? []);
    expect(LICENCES.ids).toEqual(licenceRegistry(own).ids);
    expect(LICENCES.ids.slice(0, ALLOWED_LICENCES.length)).toEqual([...ALLOWED_LICENCES]);
  });
});

describe('project licence data', () => {
  it('has only valid entries, unique ids and allowed licences', () => {
    const ids = new Set<string>();
    for (const entry of LICENCE_ENTRIES) {
      validateLicenceEntry(entry);
      expect(LICENCES.ids).toContain(entry.licence);
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);
    }
  });

  it('covers the fonts (OFL), avatars and sounds', () => {
    const byId = new Map(LICENCE_ENTRIES.map((e) => [e.id, e]));
    expect(byId.get('font.rubik')?.licence).toBe('OFL-1.1');
    expect(byId.get('font.nunito-sans')?.licence).toBe('OFL-1.1');
    expect(byId.get('sounds.effects')?.licence).toBe('CC0-1.0');
    expect(LICENCE_ENTRIES.some((e) => e.kind === 'avatar')).toBe(true);
  });

  it('docs/LICENSES.md is up to date (run `npm run licenses -w @bokstavsjakt/content`)', () => {
    const file = readFileSync(join(__dirname, '../../../docs/LICENSES.md'), 'utf8');
    expect(file).toBe(renderLicensesMd(LICENCE_ENTRIES));
  });
});
