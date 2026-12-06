import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import appJson from '../../app.json';
import { darkColors, lightColors } from '../theme/tokens';
import { Kubi } from './Kubi';

const HIDDEN = { includeHiddenElements: true };

describe('Kubi app icons (BJ-339)', () => {
  /** Width and height from a PNG's IHDR chunk. */
  function pngSize(file: string): [number, number] {
    const buf = readFileSync(join(__dirname, '../..', file));
    expect(buf.subarray(1, 4).toString('latin1')).toBe('PNG');
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }

  it('app.json points at the generated icon, adaptive icon and favicon', () => {
    const { expo } = appJson;
    expect(pngSize(expo.icon)).toEqual([1024, 1024]);
    expect(pngSize(expo.android.adaptiveIcon.foregroundImage)).toEqual([1024, 1024]);
    expect(expo.android.adaptiveIcon.backgroundColor).toBe(lightColors.background);
    expect(pngSize(expo.web.favicon)).toEqual([48, 48]);
  });

  it('app.json has the Android themed (monochrome) icon and a Kubi splash in both themes', () => {
    const { expo } = appJson;
    expect(pngSize(expo.android.adaptiveIcon.monochromeImage)).toEqual([1024, 1024]);
    const plugins = expo.plugins as unknown[];
    const splash = plugins.find(
      (p): p is [string, Record<string, unknown>] =>
        Array.isArray(p) && p[0] === 'expo-splash-screen',
    );
    expect(splash).toBeDefined();
    const options = splash?.[1] as {
      image: string;
      backgroundColor: string;
      dark: { image: string; backgroundColor: string };
    };
    expect(pngSize(options.image)).toEqual([1024, 1024]);
    expect(options.backgroundColor).toBe(lightColors.background);
    expect(options.dark.backgroundColor).toBe(darkColors.background);
    expect(options.dark.image).toBe(options.image);
  });
});

describe('Kubi (BJ-339)', () => {
  it('is decorative by default', async () => {
    await render(<Kubi pose="wink" testID="k" />);
    expect(screen.getByTestId('kubi-wink', HIDDEN)).toBeOnTheScreen();
    expect(screen.getByTestId('k', HIDDEN).props.accessible).toBe(false);
    expect(screen.getByTestId('k', HIDDEN).props.importantForAccessibility).toBe(
      'no-hide-descendants',
    );
  });

  it('is an image with a label when one is given', async () => {
    await render(<Kubi accessibilityLabel="Kubi, bokstavskuben" size={80} />);
    expect(screen.getByRole('image', { name: 'Kubi, bokstavskuben' })).toBeOnTheScreen();
    expect(screen.getByTestId('kubi-idle', HIDDEN)).toBeOnTheScreen();
  });

  it('puts the letter on its front face in the display font', async () => {
    await render(<Kubi pose="letter" letter="Å" size={120} />);
    const glyph = screen.getByText('Å', HIDDEN);
    const style = StyleSheet.flatten(glyph.props.style as TextStyle) ?? {};
    expect(style.color).toBe(lightColors.onPrimary);
    expect(style.fontSize).toBe(48);
    expect(glyph.props.allowFontScaling).toBe(false);
  });
});
