import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import type { Theme } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';

export interface ButtonProps {
  /** Visible text; also the screen-reader label unless `accessibilityLabel` is given. */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  icon?: ReactNode;
  testID?: string;
  style?: ViewStyle;
}

function colorsFor(theme: Theme, variant: ButtonVariant) {
  const c = theme.colors;
  switch (variant) {
    case 'primary':
      return { bg: c.primary, fg: 'onPrimary' as const, shadow: true };
    case 'secondary':
      return { bg: c.accent, fg: 'onAccent' as const, shadow: true };
    case 'danger':
      return { bg: c.dangerBg, fg: 'dangerText' as const, shadow: false };
    case 'tertiary':
      return { bg: c.surface, fg: 'text' as const, shadow: false };
  }
}

/**
 * "Hand-printed" button (§9.2): Tjära outline, hard `4px 4px 0` offset shadow on primary and
 * secondary, 10 px radius, ≥ 48 dp tall. Pressing pushes the face into the shadow.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityLabel,
  accessibilityHint,
  icon,
  testID,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const { bg, fg, shadow } = colorsFor(theme, variant);
  const { shape } = theme;
  const inactive = disabled || loading;
  const [pressed, setPressed] = useState(false);
  const offset = shadow && !inactive ? (pressed ? 1 : shape.shadowOffset) : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      testID={testID}
      hitSlop={4}
      style={[
        styles.root,
        { marginRight: shape.shadowOffset, marginBottom: shape.shadowOffset },
        style,
      ]}
    >
      <View>
        {shadow ? (
          <View
            testID={testID ? `${testID}-shadow` : undefined}
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: theme.colors.shadow,
                borderRadius: shape.buttonRadius,
                transform: [{ translateX: shape.shadowOffset }, { translateY: shape.shadowOffset }],
              },
            ]}
          />
        ) : null}
        <View
          testID={testID ? `${testID}-face` : undefined}
          style={[
            styles.face,
            {
              minHeight: shape.minTouch,
              backgroundColor: bg,
              borderColor: theme.colors.outline,
              borderWidth: shape.outlineWidth,
              borderRadius: shape.buttonRadius,
              opacity: inactive ? 0.55 : 1,
              transform: [
                { translateX: shape.shadowOffset - offset },
                { translateY: shape.shadowOffset - offset },
              ],
            },
          ]}
        >
          {loading ? <ActivityIndicator color={theme.colors[fg]} /> : icon}
          <Text variant="heading" color={fg} center>
            {label}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch' },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
});
