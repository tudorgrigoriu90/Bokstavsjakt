import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { localeOf, useLanguage } from '../i18n';
import { ownCapitals, upperCase } from '../i18n/upper';
import { useReducedMotion } from '../lib/useReducedMotion';
import type { ColorName } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'link';

export interface ButtonProps {
  /** Visible text (sentence case); also the screen-reader label unless `accessibilityLabel` is set. */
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

interface Look {
  bg: ColorName | null;
  fg: ColorName;
  outline: ColorName | null;
  shadow: boolean;
  upper: boolean;
}

const LOOKS: Record<ButtonVariant, Look> = {
  primary: { bg: 'primary', fg: 'onPrimary', outline: 'outline', shadow: true, upper: true },
  secondary: { bg: 'accent', fg: 'onAccent', outline: 'outline', shadow: true, upper: true },
  tertiary: { bg: 'surface', fg: 'text', outline: 'outline', shadow: false, upper: false },
  danger: { bg: 'dangerBg', fg: 'dangerText', outline: 'dangerText', shadow: false, upper: false },
  link: { bg: null, fg: 'link', outline: null, shadow: false, upper: false },
};

/**
 * "Hand-printed" button (docs/design/components.md): thick Tjära outline, hard `4 4 0` shadow on
 * primary/secondary, radius.md, 56 dp tall (link: 48 dp hit area). Pressed: the face moves into
 * the shadow; with reduced motion it darkens instead.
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
  const reduced = useReducedMotion();
  // Greek capitals carry no tonos, which textTransform would keep (OQ-237).
  const locale = localeOf(useLanguage());
  const ownCaps = ownCapitals(label);
  const { colors, shape, size, border } = theme;
  const look = LOOKS[variant];
  const [pressed, setPressed] = useState(false);
  const showShadow = look.shadow && !disabled;
  const shift = showShadow && pressed && !reduced ? shape.shadowOffset : 0;
  const bg = disabled ? colors.disabledBg : look.bg ? colors[look.bg] : 'transparent';
  const fg: ColorName = disabled ? 'disabledText' : look.fg;
  return (
    <Pressable
      accessibilityRole={variant === 'link' ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      testID={testID}
      hitSlop={4}
      style={[
        styles.root,
        look.shadow ? { marginRight: shape.shadowOffset, marginBottom: shape.shadowOffset } : null,
        style,
      ]}
    >
      <View>
        {showShadow && !(pressed && !reduced) ? (
          <View
            testID={testID ? `${testID}-shadow` : undefined}
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: colors.shadow,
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
              minHeight: variant === 'link' ? size.tap : size.button,
              backgroundColor: bg,
              borderColor: look.outline ? colors[look.outline] : 'transparent',
              borderWidth: look.outline ? border.thick : 0,
              borderRadius: shape.buttonRadius,
              transform: [{ translateX: shift }, { translateY: shift }],
            },
          ]}
        >
          {pressed && reduced && look.bg ? (
            <View
              testID={testID ? `${testID}-darken` : undefined}
              style={[StyleSheet.absoluteFill, { backgroundColor: colors.text, opacity: 0.08 }]}
            />
          ) : null}
          {loading ? <ActivityIndicator color={colors[fg]} /> : icon}
          <Text
            variant="h3"
            color={fg}
            center
            style={[
              look.upper && !ownCaps ? { textTransform: 'uppercase' } : null,
              variant === 'link' ? { textDecorationLine: 'underline' } : null,
              loading ? { opacity: 0 } : null,
            ]}
          >
            {look.upper && ownCaps ? upperCase(label, locale) : label}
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
    paddingVertical: 8,
  },
});
