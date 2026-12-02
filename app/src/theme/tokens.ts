/**
 * "Folkkonst" design tokens (PRD §9.2). Light values are exactly the PRD table; the dark theme is
 * derived from the same family: a deep folk-blue background with wheat and red accents (BJ-123).
 * Every text/background pair a component uses is declared in `TEXT_PAIRS` and checked for WCAG
 * contrast in both themes (NFR-ACC-2).
 */
export const palette = {
  dalarod: '#B3261E',
  allmogebla: '#234E8C',
  vete: '#F2C14E',
  lov: '#3F7D3A',
  linne: '#F7F1E6',
  tjara: '#2A1E17',
  white: '#FFFFFF',
} as const;

export interface ColorTokens {
  /** Dalaröd: STOPP, letter tile, active field border. */
  primary: string;
  onPrimary: string;
  /** Allmogeblå: headers, top bars, links. */
  secondary: string;
  onSecondary: string;
  /** Vete: secondary buttons (dark text), timer fill, dividers, letter-tile ring. */
  accent: string;
  onAccent: string;
  /** Löv: "Känt ord", valid states. */
  success: string;
  successText: string;
  successBg: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  link: string;
  /** Outlines and the hard offset shadow (Tjära). */
  outline: string;
  shadow: string;
  dangerBg: string;
  dangerText: string;
  /** Field background. */
  field: string;
  overlay: string;
}

export const lightColors: ColorTokens = {
  primary: palette.dalarod,
  onPrimary: palette.white,
  secondary: palette.allmogebla,
  onSecondary: palette.white,
  accent: palette.vete,
  onAccent: palette.tjara,
  success: palette.lov,
  successText: '#2F6029',
  successBg: '#E1EEDC',
  background: palette.linne,
  surface: '#FFFCF6',
  text: palette.tjara,
  textMuted: '#6A584C',
  link: palette.allmogebla,
  outline: palette.tjara,
  shadow: palette.tjara,
  dangerBg: '#F6DCD9',
  dangerText: '#8E1D17',
  field: '#FFFFFF',
  overlay: 'rgba(42, 30, 23, 0.55)',
};

export const darkColors: ColorTokens = {
  primary: palette.dalarod,
  onPrimary: palette.white,
  secondary: '#16325C',
  onSecondary: palette.linne,
  accent: palette.vete,
  onAccent: palette.tjara,
  success: '#6FAF63',
  successText: '#A9D99E',
  successBg: '#1E3A22',
  background: '#0F1E36',
  surface: '#182B4A',
  text: palette.linne,
  textMuted: '#C2B6A6',
  link: '#F2C14E',
  outline: '#E9DDC9',
  shadow: '#05090F',
  dangerBg: '#4A1C19',
  dangerText: '#FFC2BB',
  field: '#0B1729',
  overlay: 'rgba(5, 9, 15, 0.7)',
};

/** [foreground, background, large text?] pairs used by components; contrast-tested. */
export const TEXT_PAIRS: readonly (readonly [keyof ColorTokens, keyof ColorTokens, boolean])[] = [
  ['text', 'background', false],
  ['text', 'surface', false],
  ['text', 'field', false],
  ['textMuted', 'background', false],
  ['textMuted', 'surface', false],
  ['textMuted', 'field', false],
  ['link', 'background', false],
  ['link', 'surface', false],
  ['onPrimary', 'primary', false],
  ['onSecondary', 'secondary', false],
  ['onAccent', 'accent', false],
  ['successText', 'successBg', false],
  ['dangerText', 'dangerBg', false],
  ['dangerText', 'background', false],
  ['dangerText', 'surface', false],
  ['successText', 'background', false],
];
// Note: Dalaröd is never used as a text colour (fails on the dark background); error text uses
// `dangerText`.

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Component geometry from §9.2. */
export const shape = {
  outlineWidth: 2.5,
  shadowOffset: 4,
  buttonRadius: 10,
  minTouch: 48,
} as const;

export const fonts = {
  heading: 'Rubik_700Bold',
  display: 'Rubik_800ExtraBold',
  body: 'NunitoSans_400Regular',
  bodySemi: 'NunitoSans_600SemiBold',
  bodyBold: 'NunitoSans_700Bold',
  bodyHeavy: 'NunitoSans_800ExtraBold',
} as const;

export const fontSize = { caption: 13, body: 16, label: 15, title: 22, display: 32 } as const;

export type ThemeName = 'light' | 'dark';

export interface Theme {
  name: ThemeName;
  colors: ColorTokens;
  radius: typeof radius;
  spacing: typeof spacing;
  shape: typeof shape;
  fonts: typeof fonts;
  fontSize: typeof fontSize;
}

export const themes: Record<ThemeName, Theme> = {
  light: { name: 'light', colors: lightColors, radius, spacing, shape, fonts, fontSize },
  dark: { name: 'dark', colors: darkColors, radius, spacing, shape, fonts, fontSize },
};
