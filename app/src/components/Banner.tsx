import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface BannerProps {
  text: string;
  testID?: string;
}

/**
 * Inline status banner under the TopBar (docs/design/19: offline / reconnecting): 40 dp,
 * accent fill, announced politely when it appears.
 */
export function Banner({ text, testID }: BannerProps) {
  const { colors, spacing } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{
        minHeight: 40,
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xs,
        backgroundColor: colors.accent,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
      }}
    >
      <Text variant="label" color="onAccent">
        {text}
      </Text>
    </View>
  );
}
