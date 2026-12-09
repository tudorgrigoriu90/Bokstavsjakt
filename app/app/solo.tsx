import { router } from 'expo-router';

import { SoloScreen } from '@/screens/solo/SoloScreen';

export default function SoloRoute() {
  return <SoloScreen onExit={() => router.back()} onPassAndPlay={() => router.push('/pass')} />;
}
