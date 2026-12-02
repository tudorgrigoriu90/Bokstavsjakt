import { contrastRatio, luminance } from './contrast';
import { lightColors, palette, TEXT_PAIRS, themes } from './tokens';

describe('Folkkonst tokens (PRD §9.2)', () => {
  it('uses the exact light palette', () => {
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
      outline: palette.tjara,
      shadow: palette.tjara,
    });
  });

  it('has the same token keys in both themes', () => {
    expect(Object.keys(themes.dark.colors).sort()).toEqual(Object.keys(themes.light.colors).sort());
  });

  describe.each(['light', 'dark'] as const)('%s theme contrast (NFR-ACC-2)', (name) => {
    const colors = themes[name].colors;
    it.each(TEXT_PAIRS.map(([fg, bg, large]) => [fg, bg, large] as const))(
      '%s on %s',
      (fg, bg, large) => {
        expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(large ? 3 : 4.5);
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
