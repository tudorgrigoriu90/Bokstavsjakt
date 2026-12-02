import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface LetterTileProps {
  letter: string;
  /** Screen-reader label, e.g. t('round.letterLabel', { letter }). */
  accessibilityLabel: string;
  size?: number;
  testID?: string;
}

/** The round letter: a Dalaröd disc with a wheat (Vete) ring and a Tjära outline (§9.2). */
export function LetterTile({ letter, accessibilityLabel, size = 96, testID }: LetterTileProps) {
  const { colors, fonts } = useTheme();
  const ring = Math.max(4, Math.round(size / 14));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.accent,
        borderColor: colors.outline,
        borderWidth: 2.5,
        padding: ring,
        alignSelf: 'center',
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: size,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: fonts.display,
            fontSize: size * 0.5,
            lineHeight: size * 0.62,
            color: colors.onPrimary,
          }}
        >
          {letter}
        </Text>
      </View>
    </View>
  );
}
