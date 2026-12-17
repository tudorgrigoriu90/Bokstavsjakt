import { Image, Linking, Platform, Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SCREENSHOT = require('../../../assets/images/unused-app-settings.png') as number;

/**
 * Home's Android hint (BJ-462): "Manage app if unused" removes the permissions and stops the
 * notifications of an app not opened for a while, so a player who turned a notification on is
 * asked to switch it off. Closing it is remembered on this device.
 */
export function UnusedAppBanner() {
  const t = useT();
  const { colors, spacing, radius } = useTheme();
  // The friend reminder is on by default (BJ-488); it counts once the OS permission was asked.
  const wantsNotifications = useSettings(
    (s) => s.reminderEnabled || s.invitePush || (s.friendReminder && s.notificationsAsked),
  );
  const dismissed = useSettings((s) => s.unusedAppHintDismissed);
  const update = useSettings((s) => s.update);
  if (Platform.OS !== 'android' || !wantsNotifications || dismissed) return null;
  return (
    <View
      testID="unused-app-banner"
      accessibilityLiveRegion="polite"
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="bodyBold" style={{ flex: 1 }}>
          {t('home.unusedApp.title')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={() => update({ unusedAppHintDismissed: true })}
          style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text importantForAccessibility="no">✕</Text>
        </Pressable>
      </View>
      <Text>{t('home.unusedApp.body')}</Text>
      <Image
        source={SCREENSHOT}
        accessibilityLabel={t('home.unusedApp.imageA11y')}
        resizeMode="contain"
        style={{
          width: '100%',
          height: undefined,
          aspectRatio: 680 / 213,
          borderRadius: radius.md,
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.unusedApp.open')}
        onPress={() => void Linking.openSettings()}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text variant="bodyBold" color="link">
          {`${t('home.unusedApp.open')} ›`}
        </Text>
      </Pressable>
    </View>
  );
}
