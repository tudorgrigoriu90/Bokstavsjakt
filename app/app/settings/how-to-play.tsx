import { router } from 'expo-router';

import { HowToPlayScreen } from '@/screens/about/HowToPlayScreen';

export default function HowToPlayRoute() {
  return <HowToPlayScreen onBack={() => router.back()} />;
}
