import { Redirect } from 'expo-router';

import { HomeScreen } from '@/screens/home/HomeScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';
import { usePendingInvite } from '@/stores/pendingInvite';
import { useAgeConfirmed } from '@/stores/session';

export default function Home() {
  const ageConfirmed = useAgeConfirmed();
  const next = useOnboarding((s) => nextOnboardingRoute(s, { ageConfirmed }));
  const invite = usePendingInvite((s) => s.code);
  if (next) return <Redirect href={next} />;
  // An invite link that arrived before onboarding continues to the join flow (BJ-141).
  if (invite) return <Redirect href={{ pathname: '/r/[code]', params: { code: invite } }} />;
  return <HomeScreen />;
}
