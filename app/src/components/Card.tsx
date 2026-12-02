import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/useTheme';

export interface CardProps {
  children: ReactNode;
  /** When set the card is a button (role "button"). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  selected?: boolean;
  testID?: string;
  style?: ViewStyle;
}

/** Surface with a Tjära outline. Selected cards get a Dalaröd border. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  selected,
  testID,
  style,
}: CardProps) {
  const { colors, radius, spacing } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderColor: selected ? colors.primary : colors.outline,
    borderWidth: selected ? 3 : 2,
    borderRadius: radius.md,
    padding: spacing.md,
  };
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={selected === undefined ? undefined : { selected }}
        onPress={onPress}
        testID={testID}
        style={[base, style]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel ? 'summary' : undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[base, style]}
    >
      {children}
    </View>
  );
}
