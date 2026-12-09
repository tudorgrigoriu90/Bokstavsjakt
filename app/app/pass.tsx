import { router } from 'expo-router';

import { PassPlayScreen } from '@/screens/solo/PassPlayScreen';

export default function PassPlayRoute() {
  return <PassPlayScreen onExit={() => router.back()} />;
}
