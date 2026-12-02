import { Switch, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface ToggleRowProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Optional helper text under the label. */
  help?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  testID?: string;
}

/** 56 dp row: label left, native Switch right (docs/design/components.md "Toggle row"). */
export function ToggleRow({
  label,
  value,
  onChange,
  help,
  accessibilityHint,
  disabled = false,
  testID,
}: ToggleRowProps) {
  const { colors, spacing } = useTheme();
  return (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
        paddingVertical: help ? spacing.sm : 0,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="body" importantForAccessibility="no">
          {label}
        </Text>
        {help ? (
          <Text variant="caption" color="textMuted">
            {help}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ checked: value, disabled }}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.secondary, false: colors.outline }}
        thumbColor={colors.surface}
      />
    </View>
  );
}
