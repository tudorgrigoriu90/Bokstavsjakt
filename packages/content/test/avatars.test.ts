import {
  AVATARS,
  AVATAR_IDS,
  AVATAR_PALETTE,
  DEFAULT_AVATAR_ID,
  LICENCE_ENTRIES,
  containsProfanity,
  getAvatar,
} from '../src';

const ALLOWED_ELEMENTS = new Set(['svg', 'g', 'circle', 'ellipse', 'path']);

/**
 * A strict mini XML well-formedness check for our SVG subset: balanced tags, quoted attributes,
 * no text nodes, no scripts or external references. Returns the list of element names.
 */
function parseSvg(markup: string): string[] {
  const stack: string[] = [];
  const elements: string[] = [];
  const TAG = /<(\/?)([a-z]+)((?:\s+[a-zA-Z-]+="[^"<>]*")*)\s*(\/?)>/gy;
  let pos = 0;
  while (pos < markup.length) {
    TAG.lastIndex = pos;
    const m = TAG.exec(markup);
    if (!m) throw new Error(`malformed markup at ${pos}: ${markup.slice(pos, pos + 30)}`);
    const [, closing, name = '', attrs = '', selfClosing] = m;
    if (!ALLOWED_ELEMENTS.has(name)) throw new Error(`element <${name}> not allowed`);
    const attrNames = [...attrs.matchAll(/([a-zA-Z-]+)=/g)].map((a) => a[1]);
    if (new Set(attrNames).size !== attrNames.length) throw new Error('duplicate attribute');
    if (closing) {
      if (stack.pop() !== name) throw new Error(`unbalanced </${name}>`);
    } else {
      elements.push(name);
      if (!selfClosing) stack.push(name);
    }
    pos = TAG.lastIndex;
  }
  if (stack.length > 0) throw new Error(`unclosed <${stack.join(', ')}>`);
  return elements;
}

describe('parseSvg (test helper)', () => {
  it.each([
    ['<svg><g></svg>', /unbalanced/],
    ['<svg>', /unclosed/],
    ['<svg>text</svg>', /malformed/],
    ['<script></script>', /not allowed/],
    ['<svg a="1" a="2"></svg>', /duplicate/],
  ])('rejects %s', (markup, message) => {
    expect(() => parseSvg(markup)).toThrow(message);
  });
});

describe('avatar set (BJ-132)', () => {
  it('has at least 24 avatars with stable ids av01, av02, …', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(24);
    AVATARS.forEach((a, i) => expect(a.id).toBe(`av${String(i + 1).padStart(2, '0')}`));
    expect(AVATAR_IDS).toEqual(AVATARS.map((a) => a.id));
  });

  it('has a Swedish and an English accessibility label for each, unique and clean', () => {
    for (const lang of ['sv', 'en'] as const) {
      const labels = AVATARS.map((a) => a.label[lang]);
      expect(new Set(labels).size).toBe(labels.length);
      for (const label of labels) {
        expect(label.length).toBeGreaterThanOrEqual(3);
        expect(containsProfanity(label, 'sv')).toBe(false);
      }
    }
  });

  it.each(AVATARS.map((a) => [a.id, a] as const))('%s is well-formed SVG', (_id, avatar) => {
    expect(
      avatar.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'),
    ).toBe(true);
    expect(parseSvg(avatar.svg)[0]).toBe('svg');
  });

  it('uses only design-token colours', () => {
    const allowed = new Set<string>([...Object.values(AVATAR_PALETTE), 'none']);
    for (const a of AVATARS) {
      for (const m of a.svg.matchAll(/(?:fill|stroke)="([^"]*)"/g)) {
        expect(allowed).toContain(m[1]);
      }
    }
  });

  it('has distinct artwork for every avatar', () => {
    expect(new Set(AVATARS.map((a) => a.svg)).size).toBe(AVATARS.length);
  });

  it('stays within the 300 KB asset budget', () => {
    const bytes = AVATARS.reduce((sum, a) => sum + Buffer.byteLength(a.svg, 'utf8'), 0);
    expect(bytes).toBeLessThanOrEqual(300 * 1024);
  });

  it('is listed as original work in the licence data', () => {
    const entry = LICENCE_ENTRIES.find((e) => e.id === 'avatars.folkkonst');
    expect(entry).toMatchObject({
      licence: 'LicenseRef-Original',
      status: 'shipped',
      count: AVATARS.length,
    });
  });

  it('looks avatars up by id', () => {
    expect(getAvatar(DEFAULT_AVATAR_ID)?.label.sv).toBe('Älg med blomkrans');
    expect(getAvatar('av99')).toBeUndefined();
  });
});
