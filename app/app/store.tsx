import { router, useLocalSearchParams } from 'expo-router';

import { StoreScreen, type StoreSource } from '@/screens/store/StoreScreen';

const SOURCES: readonly StoreSource[] = ['home', 'settings', 'limit', 'profile', 'promo'];

export default function StoreRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const source = SOURCES.find((s) => s === from) ?? 'home';
  return <StoreScreen source={source} onBack={() => router.back()} />;
}
