import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAnalyticsLifecycle } from '@/analytics';
import { ToastHost } from '@/components/Toast';
import { CountryNoticeHost } from '@/screens/country/CountryNotice';
import { sentrySdk, startCrashReporting } from '@/crash';
import { SessionGate } from '@/screens/session/SessionGate';
import { startInvitePushListener } from '@/notifications/invitePush';
import { startReminderSync, startReminderTapListener } from '@/notifications/reminders';
import { startConnectivityWatch } from '@/stores/connectivity';
import { startRecentRoomsSync } from '@/stores/recentRooms';
import { startEntitlementsSync } from '@/stores/entitlements';
import { startPurchasesIdentity } from '@/purchases';
import { useSession } from '@/stores/session';
import { startSettingsSync } from '@/stores/settingsSync';
import { fontAssets } from '@/theme/fonts';
import { useTheme } from '@/theme/useTheme';
import { startAppVersionCheck } from '@/version/appVersion';
import { noteLaunchRoute } from '@/pro/proPromo';
import { VersionGate } from '@/version/VersionGate';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const theme = useTheme();
  // Mirrors Settings to profiles.settings once signed in (FR-110).
  useEffect(() => startSettingsSync(), []);
  // Local daily reminders, re-planned from Settings and the daily status (FR-100).
  useEffect(() => startReminderSync(), []);
  useEffect(() => startReminderTapListener(() => router.push('/room/create')), []);
  // A tapped invite push from a friend opens the join flow (FR-101, BJ-241).
  useEffect(
    () =>
      startInvitePushListener(
        (code) => router.push({ pathname: '/r/[code]', params: { code } }),
        () => router.push('/friends'),
      ),
    [],
  );
  // Offline banners (BJ-140); reachability is probed against our own backend.
  useEffect(() => startConnectivityWatch(process.env.EXPO_PUBLIC_SUPABASE_URL), []);
  // Store purchases are tied to the Supabase uid for the webhook (ADR-0003).
  useEffect(() => startPurchasesIdentity(), []);
  // Pro and packs as the server sees them, re-read on every sign-in (FR-121).
  useEffect(() => startEntitlementsSync(), []);
  // Crash reports: consent + 13+ + an EU DSN only, scrubbed of PII (NFR-OBS-2, BJ-321).
  useEffect(
    () =>
      startCrashReporting({
        dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
        sdk: sentrySdk,
        environment: __DEV__ ? 'development' : 'production',
      }),
    [],
  );
  // "Senaste rum" on Home: every room I enter is remembered (FR-012, BJ-142).
  useEffect(() => startRecentRoomsSync(), []);
  // Minimum supported version: blocking screen or Home banner (NFR-REL-6, BJ-304).
  useEffect(() => startAppVersionCheck(), []);
  // Consent-gated analytics: app_open + periodic flush once signed in (BJ-136).
  useAnalyticsLifecycle(useSession((s) => s.status === 'ready'));
  // BJ-470: the Pro carousel may only show on a launch that opened on Home.
  const pathname = usePathname();
  useEffect(() => noteLaunchRoute(pathname), [pathname]);
  // Keep the native splash until the bundled fonts are ready; fall back to system fonts on error.
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <VersionGate>
          <SessionGate>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            />
          </SessionGate>
        </VersionGate>
        <ToastHost />
        <CountryNoticeHost />
      </View>
    </SafeAreaProvider>
  );
}
