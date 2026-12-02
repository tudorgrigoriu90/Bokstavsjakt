/**
 * "Folkkonst" design tokens. The single source is docs/design/tokens.json (BJ-122/123, PRD §9.2);
 * this module only types it and adds the app-side font family names. Never hard-code colours in
 * components: use `useTheme().colors`.
 */
import tokens from '../../../docs/design/tokens.json';

export type ColorTokens = { [K in keyof typeof tokens.color.light]: string };
export type ColorName = keyof ColorTokens;

export const lightColors: ColorTokens = tokens.color.light;
export const darkColors: ColorTokens = tokens.color.dark;

export interface ContrastPair {
  fg: ColorName;
  bg: ColorName;
  min: number;
  use: string;
}

/** Text/background (and non-text) pairs with their minimum WCAG ratio; tested in both themes. */
export const CONTRAST_PAIRS = tokens.contrastPairs as ContrastPair[];

export const spacing = {
  xs: tokens.space['1'],
  sm: tokens.space['2'],
  md: tokens.space['3'],
  lg: tokens.space['4'],
  xl: tokens.space['5'],
  xxl: tokens.space['6'],
  xxxl: tokens.space['7'],
} as const;

export const radius = tokens.radius;
export const border = tokens.border;
export const size = tokens.size;
export const letterTileSize = tokens.letterTile;
/** Durations in ms; `motion.reduced.*` with reduced motion (NFR-ACC-4). */
export const motion = tokens.motion;
// Later: tokens.avatar (sizes), tokens.opacity — export when used.

/** Component geometry (§9.2). */
export const shape = {
  shadowOffset: tokens.shadow.hard.x,
  buttonRadius: tokens.radius.md,
  minTouch: tokens.size.tap,
} as const;

/** Loaded font names (see fonts.ts); Rubik for headings, Nunito Sans for UI text. */
export const fonts = {
  heading: 'Rubik_700Bold',
  display: 'Rubik_800ExtraBold',
  body: 'NunitoSans_400Regular',
  bodySemi: 'NunitoSans_600SemiBold',
  bodyBold: 'NunitoSans_700Bold',
  bodyHeavy: 'NunitoSans_800ExtraBold',
} as const;

export const fontSize = tokens.fontSize;
export const lineHeight = tokens.lineHeight;

export type ThemeName = 'light' | 'dark';

export interface Theme {
  name: ThemeName;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  border: typeof border;
  size: typeof size;
  shape: typeof shape;
  fonts: typeof fonts;
  fontSize: typeof fontSize;
}

const shared = { spacing, radius, border, size, shape, fonts, fontSize };

export const themes: Record<ThemeName, Theme> = {
  light: { name: 'light', colors: lightColors, ...shared },
  dark: { name: 'dark', colors: darkColors, ...shared },
};
