import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { StateScreen } from '../../components/StateScreen';
import { Text } from '../../components/Text';
import { APP_NAME } from '../../config/brand';
import { useT } from '../../i18n';
import { useStoresHydrated } from '../../stores/hydration';
import { useSession } from '../../stores/session';
import { useTheme } from '../../theme/useTheme';

/**
 * Runs the anonymous sign-in on first launch (BJ-130) and renders the app once the profile is
 * ready. While offline it shows the offline state; the store retries with backoff meanwhile.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const status = useSession((s) => s.status);
  const bootstrap = useSession((s) => s.bootstrap);
  const retryNow = useSession((s) => s.retryNow);
  const hydrated = useStoresHydrated();

  useEffect(() => {
    if (useSession.getState().status === 'idle') void bootstrap();
  }, [bootstrap]);

  if (status === 'ready' && hydrated) return <>{children}</>;
  if (status === 'offline') {
    return (
      <StateScreen
        testID="state-offline"
        title={t('state.offline.title')}
        body={t('state.offline.body')}
        primary={{ label: t('state.retry'), onPress: () => void retryNow() }}
      />
    );
  }
  if (status === 'error') {
    return (
      <StateScreen
        testID="state-error"
        title={t('state.unknown.title')}
        body={t('state.unknown.body')}
        primary={{ label: t('state.retry'), onPress: () => void retryNow() }}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityLabel={t('common.connecting')}
      accessibilityState={{ busy: true }}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.lg,
        backgroundColor: colors.background,
      }}
    >
      <Text variant="h1">{APP_NAME}</Text>
      <ActivityIndicator color={colors.primary} />
      <Text color="textMuted">{t('common.connecting')}</Text>
    </View>
  );
}
