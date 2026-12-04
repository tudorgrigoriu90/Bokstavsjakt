import { getRomanianCategoryLibrary } from '@bokstavsjakt/content';

import { en } from './en';
import { ro } from './ro';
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

const SV = leaves(sv);

describe('en dictionary (FR-162 key parity)', () => {
  const d = leaves(en);

  it('has exactly the keys of sv', () => {
    expect([...d.keys()].sort()).toEqual([...SV.keys()].sort());
  });

  it('keeps every {placeholder} of the Swedish text and no text is empty', () => {
    for (const [key, text] of SV) {
      expect([key, placeholders(d.get(key) ?? '')]).toEqual([key, placeholders(text)]);
      expect([key, (d.get(key) ?? '').trim().length > 0]).toEqual([key, true]);
    }
  });
});

describe('ro dictionary (FR-162 key parity, lagging keys allowed until enabled)', () => {
  const d = leaves(ro);

  it('has no keys that sv lacks', () => {
    expect([...d.keys()].filter((k) => !SV.has(k))).toEqual([]);
  });

  it('keeps every {placeholder} of the Swedish text and no text is empty', () => {
    for (const [key, text] of d) {
      expect([key, placeholders(text)]).toEqual([key, placeholders(SV.get(key) ?? '')]);
      expect([key, text.trim().length > 0]).toEqual([key, true]);
    }
  });

  it('translates most of sv (≥ 80 % of the keys)', () => {
    expect(d.size / SV.size).toBeGreaterThanOrEqual(0.8);
  });
});

describe('ro', () => {
  it('uses comma-below ș/ț, never the cedilla forms ş/ţ (OQ-38)', () => {
    const all = [...leaves(ro).values()].join('\n');
    expect(all).not.toMatch(/[şţŞŢ]/u);
    expect(all).toMatch(/[șț]/u);
  });

  it('category names come from content, not from the UI file', () => {
    expect(getRomanianCategoryLibrary().length).toBeGreaterThan(0);
  });
});
