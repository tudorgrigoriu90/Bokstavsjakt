import { router } from 'expo-router';

import { AboutScreen } from '@/screens/about/AboutScreen';

export default function AboutRoute() {
  return (
    <AboutScreen
      onBack={() => router.back()}
      onOpenLicenses={() => router.push('/settings/licenses')}
      onHowToPlay={() => router.push('/settings/how-to-play')}
    />
  );
}
