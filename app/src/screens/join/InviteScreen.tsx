import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';

import { codeFromInvite } from '../../lib/invite';
import { nextOnboardingRoute, useOnboarding } from '../../stores/onboarding';
import { usePendingInvite } from '../../stores/pendingInvite';
import { useAgeConfirmed } from '../../stores/session';
import { JoinScreen } from './JoinScreen';

export interface InviteScreenProps {
  /** The raw `/r/<segment>` from the link. */
  code: string;
}

/**
 * Invite link landing (BJ-141, FR-011). With onboarding done it joins straight away with
 * source `link`; otherwise the code waits in `usePendingInvite` while onboarding runs, and Home
 * sends the player back here afterwards.
 */
export function InviteScreen({ code }: InviteScreenProps) {
  const ageConfirmed = useAgeConfirmed();
  const next = useOnboarding((s) => nextOnboardingRoute(s, { ageConfirmed }));
  const roomCode = codeFromInvite(code) ?? code.toUpperCase();

  useEffect(() => {
    if (next) usePendingInvite.getState().remember(roomCode);
    else usePendingInvite.getState().clear();
  }, [next, roomCode]);

  if (next) return <Redirect href={next} />;
  return (
    <JoinScreen initialCode={roomCode} autoJoin source="link" onBack={() => router.replace('/')} />
  );
}
