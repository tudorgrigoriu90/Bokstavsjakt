import { router } from 'expo-router';

import { BlockedScreen } from '@/screens/settings/BlockedScreen';

export default function BlockedRoute() {
  return <BlockedScreen onBack={() => router.back()} />;
}
