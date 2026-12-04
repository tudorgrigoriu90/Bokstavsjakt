import type { ReactNode } from 'react';
import {
  Pressable,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
} from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  onPress: () => void;
  /** Selected chips use `color.secondary` (docs/design/components.md "Chip"). */
  selected?: boolean;
  /** A trailing glyph such as ✕ (decorative; describe the action in the label). */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** `button` (default), `checkbox` or `radio` for filter chips. */
  role?: 'button' | 'checkbox' | 'radio';
  onLongPress?: () => void;
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  disabled?: boolean;
  testID?: string;
}

/** Pill chip: 40 dp visual, 48 dp hit area, outline; selected = Allmogeblå. */
export function Chip({
  label,
  onPress,
  selected = false,
  trailing,
  accessibilityLabel,
  accessibilityHint,
  role = 'button',
  onLongPress,
  accessibilityActions,
  onAccessibilityAction,
  disabled = false,
  testID,
}: ChipProps) {
  const { colors, radius, spacing, border } = useTheme();
  const fg = selected ? 'onSecondary' : 'text';
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={
        role === 'button' ? { disabled } : { disabled, checked: selected, selected }
      }
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={4}
      style={{
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: border.thin,
        borderColor: colors.outline,
        backgroundColor: selected ? colors.secondary : colors.surface,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Text variant="label" color={fg}>
        {label}
      </Text>
      {trailing ? (
        <Text variant="label" color={fg} importantForAccessibility="no">
          {trailing}
        </Text>
      ) : null}
    </Pressable>
  );
}
