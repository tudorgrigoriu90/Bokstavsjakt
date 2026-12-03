import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOWED_LICENCES,
  LICENCE_ENTRIES,
  LicenceError,
  renderLicensesMd,
  validateBundleMeta,
  validateLicenceEntry,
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

describe('project licence data', () => {
  it('has only valid entries, unique ids and allowed licences', () => {
    const ids = new Set<string>();
    for (const entry of LICENCE_ENTRIES) {
      validateLicenceEntry(entry);
      expect(ALLOWED_LICENCES).toContain(entry.licence);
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
