import {
  AVATAR_PALETTE,
  KUBI_FRONT,
  KUBI_POSES,
  KUBI_VIEWBOX,
  LICENCE_ENTRIES,
  kubiSvg,
} from '../src';

/** Element names of a self-contained SVG, rejecting anything outside our safe subset. */
function elements(markup: string): string[] {
  const allowed = new Set(['svg', 'g', 'circle', 'ellipse', 'path', 'rect']);
  const names = [...markup.matchAll(/<([a-z]+)\b/g)].map((m) => m[1] ?? '');
  for (const n of names) if (!allowed.has(n)) throw new Error(`<${n}> not allowed`);
  const opened = names.length;
  const closed = (markup.match(/<\/[a-z]+>|\/>/g) ?? []).length;
  if (opened !== closed) throw new Error('unbalanced markup');
  return names;
}

const colours = (markup: string) => new Set(markup.match(/#[0-9A-F]{6}/gi) ?? []);

describe('Kubi, the letter cube mascot (BJ-339)', () => {
  it('has at least the poses idle, laugh and wink, plus a blank letter face', () => {
    expect(KUBI_POSES).toEqual(expect.arrayContaining(['idle', 'laugh', 'wink', 'letter']));
  });

  it.each(KUBI_POSES)('%s is a safe, self-contained SVG in the Dala palette', (pose) => {
    const svg = kubiSvg(pose);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(elements(svg)[0]).toBe('svg');
    expect(svg).not.toMatch(/href|script|url\(|<text/i);
    const palette = new Set<string>(Object.values(AVATAR_PALETTE));
    for (const c of colours(svg)) expect(palette.has(c)).toBe(true);
  });

  it('draws a different face per pose', () => {
    const all = KUBI_POSES.map((p) => kubiSvg(p));
    expect(new Set(all).size).toBe(all.length);
  });

  it('the letter pose leaves the front face free for the letter (no eyes, no mouth)', () => {
    expect(kubiSvg('letter')).not.toContain('kubi-eye');
    expect(kubiSvg('idle')).toContain('kubi-eye');
  });

  it('takes a palette, padding and a background for the app icon', () => {
    const svg = kubiSvg('idle', {
      palette: { ...AVATAR_PALETTE, tjara: '#000000' },
      padding: 30,
      background: AVATAR_PALETTE.linne,
    });
    expect(svg).toContain('viewBox="-30 -30 180 180"');
    expect(svg).toContain('#000000');
    expect(svg).toContain(`<rect x="-30" y="-30" width="180" height="180" fill="#F7F1E6"/>`);
    expect(kubiSvg('idle')).toContain('viewBox="0 0 120 120"');
    expect(kubiSvg('idle')).not.toContain('<rect');
  });

  it('exposes the front face box the app lays the letter on', () => {
    expect(KUBI_VIEWBOX).toBe(120);
    expect(KUBI_FRONT.x + KUBI_FRONT.size).toBeLessThanOrEqual(KUBI_VIEWBOX);
    expect(kubiSvg('letter')).toContain(`M24,${KUBI_FRONT.y} `);
  });

  it('is listed as original artwork in the licences', () => {
    const entry = LICENCE_ENTRIES.find((e) => e.id === 'mascot.kubi');
    expect(entry).toMatchObject({ licence: 'LicenseRef-Original', status: 'shipped' });
  });
});
