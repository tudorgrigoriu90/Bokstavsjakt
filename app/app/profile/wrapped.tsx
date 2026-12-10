import { router } from 'expo-router';

import { WrappedScreen } from '@/screens/profile/WrappedScreen';

/** `/profile/wrapped`: the Club member's year (BJ-344), December and January. */
export default function WrappedRoute() {
  return <WrappedScreen onBack={() => router.back()} />;
}
