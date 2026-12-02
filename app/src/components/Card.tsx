import { useState, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/useTheme';

export interface CardProps {
  children: ReactNode;
  /** When set the card is a button (role "button"); pressed fill is `surfaceAlt`. */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  selected?: boolean;
  /** Adds the hard offset shadow (tappable cards such as the Home tiles). */
  raised?: boolean;
  testID?: string;
  style?: ViewStyle;
}

export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  selected,
  raised = false,
  testID,
  style,
}: CardProps) {
  const { colors, radius, spacing, border, shape } = useTheme();
  const [pressed, setPressed] = useState(false);
  const base: ViewStyle = {
    backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
    borderColor: selected ? colors.primary : colors.outline,
    borderWidth: selected ? border.thick : border.thin,
    borderRadius: radius.md,
    padding: spacing.lg,
  };
  const body = onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      testID={testID}
      style={[base, style]}
    >
      {children}
    </Pressable>
  ) : (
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
  if (!raised) return body;
  return (
    <View style={{ marginRight: shape.shadowOffset, marginBottom: shape.shadowOffset }}>
      <View
        style={{
          position: 'absolute',
          left: shape.shadowOffset,
          top: shape.shadowOffset,
          right: -shape.shadowOffset,
          bottom: -shape.shadowOffset,
          borderRadius: radius.md,
          backgroundColor: colors.shadow,
        }}
      />
      {body}
    </View>
  );
}
