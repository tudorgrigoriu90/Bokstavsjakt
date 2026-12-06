import { Redirect, useLocalSearchParams } from 'expo-router';

import { codeFromInvite } from '@/lib/invite';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';
import { usePendingInvite } from '@/stores/pendingInvite';
import { useAgeConfirmed } from '@/stores/session';

export default function Home() {
  // The browser game is opened as /play/?code=<CODE> from the Pages invite page (BJ-282).
  const { code } = useLocalSearchParams<{ code?: string }>();
  const fromWeb = typeof code === 'string' ? codeFromInvite(code) : null;
  const ageConfirmed = useAgeConfirmed();
  const next = useOnboarding((s) => nextOnboardingRoute(s, { ageConfirmed }));
  const invite = usePendingInvite((s) => s.code);
  // The invite route parks the code while onboarding runs, like any invite link.
  if (fromWeb) return <Redirect href={{ pathname: '/r/[code]', params: { code: fromWeb } }} />;
  if (next) return <Redirect href={next} />;
  // An invite link that arrived before onboarding continues to the join flow (BJ-141).
  if (invite) return <Redirect href={{ pathname: '/r/[code]', params: { code: invite } }} />;
  return <HomeScreen />;
}
