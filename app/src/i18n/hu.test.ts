import { hu, huMeta } from './hu';
import { sv } from './sv';

/** Flattens a dictionary to dotted key → text. */
function leaves(node: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else for (const [kk, vv] of leaves(v, key)) out.set(kk, vv);
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('hu dictionary (BJ-441 key parity)', () => {
  const d = leaves(hu);
  const SV = leaves(sv);

  it('has exactly the keys of sv', () => {
    expect([...d.keys()].sort()).toEqual([...SV.keys()].sort());
  });

  it('keeps every {placeholder} of the Swedish text and no text is empty', () => {
    for (const [key, text] of d) {
      expect([key, placeholders(text)]).toEqual([key, placeholders(SV.get(key) ?? '')]);
      expect([key, text.trim().length > 0]).toEqual([key, true]);
    }
  });

  it('is written in Hungarian, with ő and ű (never the look-alikes õ and û)', () => {
    const all = [...d.values()].join('\n');
    expect(all).toMatch(/[őű]/u);
    expect(all).not.toMatch(/[õûÕÛ]/u);
  });

  it('links the Hungarian legal pages', () => {
    expect(huMeta).toMatchObject({
      name: 'Magyar',
      locale: 'hu-HU',
      selectable: true,
      pages: { privacy: 'adatvedelem', terms: 'feltetelek' },
    });
  });
});
