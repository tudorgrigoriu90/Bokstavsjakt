import { View } from 'react-native';

import { letterTileSize } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type LetterTileSize = 'xl' | 'md' | 'sm';

export interface LetterTileProps {
  /** Upper-case Swedish letter (Å/Ä/Ö drawn from the font glyph, never A/O with marks). */
  letter: string;
  /** Screen-reader label: t('a11y.letterTile', { letter }). */
  accessibilityLabel: string;
  size?: LetterTileSize;
  testID?: string;
}

/**
 * The round letter (docs/design/components.md): a Dalaröd tile with a thick Tjära outline, a
 * wheat (Vete) ring and the hard offset shadow.
 */
export function LetterTile({ letter, accessibilityLabel, size = 'md', testID }: LetterTileProps) {
  const { colors, fonts, radius, border, shape } = useTheme();
  const outer = letterTileSize[size];
  const ring = size === 'sm' ? 3 : letterTileSize.ring;
  const inner = outer - ring * 2;
  const offset = size === 'sm' ? 2 : shape.shadowOffset;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={{ width: outer + offset, height: outer + offset, alignSelf: 'center' }}
    >
      <View
        style={{
          position: 'absolute',
          left: offset,
          top: offset,
          width: outer,
          height: outer,
          borderRadius: radius.lg + ring,
          backgroundColor: colors.shadow,
        }}
      />
      <View
        testID={testID ? `${testID}-ring` : undefined}
        style={{
          width: outer,
          height: outer,
          borderRadius: radius.lg + ring,
          backgroundColor: colors.accent,
          padding: ring,
        }}
      >
        <View
          testID={testID ? `${testID}-tile` : undefined}
          style={{
            width: inner,
            height: inner,
            borderRadius: radius.lg,
            borderWidth: border.thick,
            borderColor: colors.outline,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: fonts.display,
              fontSize: Math.round(inner * 0.6),
              lineHeight: Math.round(inner * 0.75),
              color: colors.onPrimary,
            }}
          >
            {letter}
          </Text>
        </View>
      </View>
    </View>
  );
}
