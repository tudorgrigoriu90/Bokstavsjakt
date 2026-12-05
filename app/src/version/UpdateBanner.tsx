import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { PLAY_STORE_URL } from '@/config/brand';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/openExternal';
import { useTheme } from '@/theme/useTheme';

import { useAppVersion } from './appVersion';

/** Home's soft "update recommended" banner (docs/design/02): dismissible for this run. */
export function UpdateBanner() {
  const t = useT();
  const { colors, spacing } = useTheme();
  const show = useAppVersion((s) => s.updateRecommended && !s.updateRequired && !s.dismissed);
  const dismiss = useAppVersion((s) => s.dismiss);
  if (!show) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        backgroundColor: colors.accent,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
      }}
    >
      <Text color="onAccent" style={{ flex: 1 }}>
        {t('home.updateBanner')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void openExternal(PLAY_STORE_URL)}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text variant="bodyBold" color="onAccent">
          {t('home.update')}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={dismiss}
        style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text color="onAccent" importantForAccessibility="no">
          ✕
        </Text>
      </Pressable>
    </View>
  );
}
