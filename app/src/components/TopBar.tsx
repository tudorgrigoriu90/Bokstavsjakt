import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface TopBarProps {
  title: string;
  /** Shows a back button when set; `backLabel` is its screen-reader label (e.g. t('common.back')). */
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
}

/** Allmogeblå top bar with the wheat stripe underneath (§9.2). Handles the top safe area. */
export function TopBar({ title, onBack, backLabel, right }: TopBarProps) {
  const { colors, spacing, shape } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View>
      <View
        style={{
          backgroundColor: colors.secondary,
          paddingTop: insets.top + spacing.sm,
          paddingBottom: spacing.sm,
          paddingHorizontal: spacing.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: shape.minTouch + insets.top + spacing.md,
        }}
      >
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            hitSlop={8}
            style={{
              minWidth: shape.minTouch,
              minHeight: shape.minTouch,
              justifyContent: 'center',
            }}
          >
            <Text variant="title" color="onSecondary" importantForAccessibility="no">
              {'‹' /* i18n-ignore: chevron glyph */}
            </Text>
          </Pressable>
        ) : null}
        <Text variant="title" color="onSecondary" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {right}
      </View>
      <View testID="topbar-stripe" style={{ height: 5, backgroundColor: colors.accent }} />
    </View>
  );
}
