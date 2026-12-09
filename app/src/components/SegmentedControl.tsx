import { Pressable, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** A short visual mark before the label (e.g. a flag); hidden from screen readers. */
  icon?: string;
  /** Shown but not selectable (e.g. Fritext for under-13 hosts). */
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  /** Group label read by screen readers (e.g. "Språk"). */
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/**
 * Segmented options as a radio group (docs/design/components.md: selected segment = surface with
 * outline; the track is surfaceAlt). Each segment is ≥ 48 dp.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const { colors, radius, spacing, shape } = useTheme();
  return (
    <View style={{ gap: spacing.xs, paddingVertical: spacing.sm }}>
      <Text variant="body" importantForAccessibility="no">
        {label}
      </Text>
      <View
        testID={testID}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          backgroundColor: colors.surfaceAlt,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.outline,
          padding: spacing.xs,
          gap: spacing.xs,
        }}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{
                checked: selected,
                selected,
                disabled: option.disabled === true,
              }}
              disabled={option.disabled}
              onPress={() => onChange(option.value)}
              style={{
                flexGrow: 1,
                minHeight: shape.minTouch,
                minWidth: shape.minTouch,
                paddingHorizontal: spacing.md,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.sm,
                backgroundColor: selected ? colors.surface : colors.surfaceAlt,
                borderWidth: selected ? 2 : 0,
                borderColor: colors.outline,
              }}
            >
              <Text
                variant={selected ? 'bodyBold' : 'body'}
                color={option.disabled ? 'disabledText' : 'text'}
              >
                {option.icon ? `${option.icon} ` : ''}
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
