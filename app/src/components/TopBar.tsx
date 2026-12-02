import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface TopBarProps {
  title?: string;
  /** Shows a back button when set; `backLabel` is its screen-reader label: t('a11y.back'). */
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
  /** In-game variant: 48 dp, no back arrow (screens 07–10). */
  compact?: boolean;
}

/**
 * Allmogeblå top bar with the 4 dp wheat stripe and a 1 dp outline under it. The status-bar area
 * above it is Allmogeblå too.
 */
export function TopBar({ title, onBack, backLabel, right, compact = false }: TopBarProps) {
  const { colors, spacing, size } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View>
      <View
        style={{
          backgroundColor: colors.secondary,
          paddingTop: insets.top,
          paddingHorizontal: spacing.sm,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          minHeight: (compact ? size.topBarCompact : size.topBar) + insets.top,
        }}
      >
        {onBack && !compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            style={{
              minWidth: size.tap,
              minHeight: size.tap,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="h2" color="onSecondary" importantForAccessibility="no">
              {'←' /* i18n-ignore: arrow glyph */}
            </Text>
          </Pressable>
        ) : (
          <View style={{ width: spacing.sm }} />
        )}
        <Text
          variant="h2"
          color="onSecondary"
          accessibilityRole="header"
          numberOfLines={2}
          style={{ flex: 1 }}
        >
          {title}
        </Text>
        {right}
      </View>
      <View
        testID="topbar-stripe"
        style={{ height: size.wheatStripe, backgroundColor: colors.accent }}
      />
      <View style={{ height: 1, backgroundColor: colors.outline }} />
    </View>
  );
}
