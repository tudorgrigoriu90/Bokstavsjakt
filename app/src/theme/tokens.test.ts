import { contrastRatio, luminance } from './contrast';
import { CONTRAST_PAIRS, lightColors, themes } from './tokens';

describe('Folkkonst tokens (docs/design/tokens.json, PRD §9.2)', () => {
  it('uses the exact PRD light palette', () => {
    expect(lightColors).toMatchObject({
      primary: '#B3261E',
      secondary: '#234E8C',
      accent: '#F2C14E',
      success: '#3F7D3A',
      successText: '#2F6029',
      successBg: '#E1EEDC',
      background: '#F7F1E6',
      text: '#2A1E17',
      textMuted: '#6A584C',
      dangerBg: '#F6DCD9',
      dangerText: '#8E1D17',
      outline: '#2A1E17',
      shadow: '#2A1E17',
    });
  });

  it('has the same token keys in both themes', () => {
    expect(Object.keys(themes.dark.colors).sort()).toEqual(Object.keys(themes.light.colors).sort());
  });

  it('declares contrast pairs', () => {
    expect(CONTRAST_PAIRS.length).toBeGreaterThan(10);
  });

  describe.each(['light', 'dark'] as const)('%s theme contrast (NFR-ACC-2)', (name) => {
    const colors = themes[name].colors;
    it.each(CONTRAST_PAIRS.map((p) => [p.fg, p.bg, p.min] as const))(
      '%s on %s ≥ %d',
      (fg, bg, min) => {
        expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(min);
      },
    );
  });
});

describe('contrast helpers', () => {
  it('computes known WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(contrastRatio('#FFFFFF', '#B3261E')).toBeGreaterThan(6.4);
  });

  it('rejects non-hex colours', () => {
    expect(() => luminance('red')).toThrow(/RRGGBB/);
  });
});
