import { Redirect } from 'expo-router';

import { HomeScreen } from '@/screens/home/HomeScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';
import { useAgeConfirmed } from '@/stores/session';

export default function Home() {
  const ageConfirmed = useAgeConfirmed();
  const next = useOnboarding((s) => nextOnboardingRoute(s, { ageConfirmed }));
  if (next) return <Redirect href={next} />;
  return <HomeScreen />;
}
