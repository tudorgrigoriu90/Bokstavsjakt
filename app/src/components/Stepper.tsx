import { Pressable, View } from 'react-native';

import { useT } from '../i18n';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  testID?: string;
}

/**
 * Number stepper row (docs/design/03): label, − value +. Screen readers get one adjustable
 * control ("Antal omgångar, 5") with increment / decrement actions; the ± buttons are 48 dp.
 */
export function Stepper({ label, value, min, max, onChange, testID }: StepperProps) {
  const t = useT();
  const { colors, spacing, radius, border, size } = useTheme();
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  const button = (glyph: string, delta: number, disabled: boolean, name: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${label}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => set(value + delta)}
      testID={testID ? `${testID}-${delta > 0 ? 'inc' : 'dec'}` : undefined}
      style={{
        // min*, not fixed: the glyph grows with the font scale (BJ-315, 200 %).
        minWidth: size.tap,
        minHeight: size.tap,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm,
        borderWidth: border.thin,
        borderColor: disabled ? colors.disabledText : colors.outline,
        backgroundColor: disabled ? colors.disabledBg : colors.surface,
      }}
    >
      <Text variant="h3" color={disabled ? 'disabledText' : 'text'}>
        {glyph}
      </Text>
    </Pressable>
  );
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('a11y.stepper.value', { label, value })}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[
        { name: 'increment', label: t('a11y.stepper.increase') },
        { name: 'decrement', label: t('a11y.stepper.decrease') },
      ]}
      onAccessibilityAction={(e) =>
        set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: size.row,
        gap: spacing.sm,
      }}
    >
      <Text style={{ flex: 1 }}>{label}</Text>
      {button('−', -1, value <= min, t('a11y.stepper.decrease'))}
      <Text variant="h3" style={{ minWidth: 32, textAlign: 'center' }}>
        {String(value)}
      </Text>
      {button('+', 1, value >= max, t('a11y.stepper.increase'))}
    </View>
  );
}
