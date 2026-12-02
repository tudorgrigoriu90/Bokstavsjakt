import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { lineHeight, type ColorName, type Theme } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

export type TextVariant =
  'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyBold' | 'label' | 'caption';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: ColorName;
  center?: boolean;
}

function lh(size: number, factor: number): number {
  return Math.round(size * factor);
}

export function textStyle(theme: Theme, variant: TextVariant): TextStyle {
  const { fonts, fontSize } = theme;
  switch (variant) {
    case 'display':
      return {
        fontFamily: fonts.display,
        fontSize: fontSize.display,
        lineHeight: lh(fontSize.display, lineHeight.display),
      };
    case 'h1':
      return {
        fontFamily: fonts.display,
        fontSize: fontSize.h1,
        lineHeight: lh(fontSize.h1, lineHeight.heading),
      };
    case 'h2':
      return {
        fontFamily: fonts.heading,
        fontSize: fontSize.h2,
        lineHeight: lh(fontSize.h2, lineHeight.heading),
      };
    case 'h3':
      return {
        fontFamily: fonts.heading,
        fontSize: fontSize.h3,
        lineHeight: lh(fontSize.h3, lineHeight.heading),
      };
    case 'bodyBold':
      return {
        fontFamily: fonts.bodyHeavy,
        fontSize: fontSize.body,
        lineHeight: lh(fontSize.body, lineHeight.body),
      };
    case 'label':
      return {
        fontFamily: fonts.bodySemi,
        fontSize: fontSize.label,
        lineHeight: lh(fontSize.label, lineHeight.body),
      };
    case 'caption':
      return {
        fontFamily: fonts.body,
        fontSize: fontSize.caption,
        lineHeight: lh(fontSize.caption, lineHeight.body),
      };
    case 'body':
      return {
        fontFamily: fonts.body,
        fontSize: fontSize.body,
        lineHeight: lh(fontSize.body, lineHeight.body),
      };
  }
}

/**
 * Themed text. Scales with the system font size up to 200 % (NFR-ACC-3); layouts must wrap
 * rather than clip.
 */
export function Text({ variant = 'body', color = 'text', center, style, ...rest }: TextProps) {
  const theme = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={2}
      style={[
        textStyle(theme, variant),
        { color: theme.colors[color] },
        center ? { textAlign: 'center' } : null,
        style,
      ]}
      {...rest}
    />
  );
}
