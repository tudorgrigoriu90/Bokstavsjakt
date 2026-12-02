import { View } from 'react-native';

import type { ColorTokens } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type BadgeTone = 'success' | 'danger' | 'accent' | 'neutral' | 'info';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  /** Optional leading glyph (✓, ×, ▲); never the only signal (NFR-ACC-2). */
  icon?: string;
  accessibilityLabel?: string;
  testID?: string;
}

const TONES: Record<BadgeTone, [keyof ColorTokens, keyof ColorTokens]> = {
  success: ['successBg', 'successText'],
  danger: ['dangerBg', 'dangerText'],
  accent: ['accent', 'onAccent'],
  neutral: ['background', 'text'],
  info: ['secondary', 'onSecondary'],
};

export function Badge({ label, tone = 'neutral', icon, accessibilityLabel, testID }: BadgeProps) {
  const theme = useTheme();
  const [bg, fg] = TONES[tone];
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
        backgroundColor: theme.colors[bg],
        borderColor: theme.colors.outline,
        borderWidth: 1.5,
        borderRadius: theme.radius.pill,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}
    >
      {icon ? (
        <Text variant="caption" color={fg}>
          {icon}
        </Text>
      ) : null}
      <Text variant="caption" color={fg} style={{ fontFamily: theme.fonts.bodyBold }}>
        {label}
      </Text>
    </View>
  );
}
