import { View } from 'react-native';

import type { ColorName } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

/** Variants from docs/design/components.md. Always icon + text (never colour alone, NFR-ACC-2). */
export type BadgeVariant = 'known' | 'count' | 'host' | 'pro' | 'invalid' | 'reported' | 'override';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  accessibilityLabel?: string;
  testID?: string;
}

const LOOK: Record<BadgeVariant, { bg: ColorName; fg: ColorName; icon: string | null }> = {
  known: { bg: 'successBg', fg: 'successText', icon: '✓' },
  count: { bg: 'accent', fg: 'onAccent', icon: null },
  host: { bg: 'accent', fg: 'onAccent', icon: '♛' },
  pro: { bg: 'secondary', fg: 'onSecondary', icon: null },
  invalid: { bg: 'dangerBg', fg: 'dangerText', icon: '✕' },
  reported: { bg: 'dangerBg', fg: 'dangerText', icon: '⚑' },
  override: { bg: 'surfaceAlt', fg: 'text', icon: '✎' },
};

export function Badge({ label, variant = 'count', accessibilityLabel, testID }: BadgeProps) {
  const theme = useTheme();
  const look = LOOK[variant];
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        alignItems: 'center',
        gap: 4,
        minHeight: 24,
        backgroundColor: theme.colors[look.bg],
        borderColor: theme.colors.outline,
        borderWidth: 1.5,
        borderRadius: theme.radius.pill,
        paddingHorizontal: 8,
      }}
    >
      {look.icon ? (
        <Text variant="caption" color={look.fg} importantForAccessibility="no" numberOfLines={1}>
          {look.icon}
        </Text>
      ) : null}
      <Text
        variant="caption"
        color={look.fg}
        numberOfLines={1}
        style={{ fontFamily: theme.fonts.bodyHeavy }}
      >
        {label}
      </Text>
    </View>
  );
}
