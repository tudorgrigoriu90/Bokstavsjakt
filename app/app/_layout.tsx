import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/Toast';
import { SessionGate } from '@/screens/session/SessionGate';
import { startSettingsSync } from '@/stores/settingsSync';
import { fontAssets } from '@/theme/fonts';
import { useTheme } from '@/theme/useTheme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const theme = useTheme();
  // Mirrors Settings to profiles.settings once signed in (FR-110).
  useEffect(() => startSettingsSync(), []);
  // Keep the native splash until the bundled fonts are ready; fall back to system fonts on error.
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={theme.name === 'dark' ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <SessionGate>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.background },
            }}
          />
        </SessionGate>
        <ToastHost />
      </View>
    </SafeAreaProvider>
  );
}
