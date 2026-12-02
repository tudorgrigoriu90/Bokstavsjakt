import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import type { ColorTokens, Theme } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

export type TextVariant =
  'display' | 'title' | 'heading' | 'body' | 'bodyBold' | 'label' | 'caption';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: keyof ColorTokens;
  center?: boolean;
}

export function textStyle(theme: Theme, variant: TextVariant): TextStyle {
  const { fonts, fontSize } = theme;
  switch (variant) {
    case 'display':
      return { fontFamily: fonts.display, fontSize: fontSize.display, lineHeight: 40 };
    case 'title':
      return { fontFamily: fonts.heading, fontSize: fontSize.title, lineHeight: 28 };
    case 'heading':
      return { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24 };
    case 'bodyBold':
      return { fontFamily: fonts.bodyBold, fontSize: fontSize.body, lineHeight: 22 };
    case 'label':
      return { fontFamily: fonts.bodySemi, fontSize: fontSize.label, lineHeight: 20 };
    case 'caption':
      return { fontFamily: fonts.body, fontSize: fontSize.caption, lineHeight: 18 };
    case 'body':
      return { fontFamily: fonts.body, fontSize: fontSize.body, lineHeight: 22 };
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
