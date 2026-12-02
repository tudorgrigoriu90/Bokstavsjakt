import { router } from 'expo-router';

import { ProfileScreen } from '@/screens/onboarding/ProfileScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';

export default function OnboardingProfileRoute() {
  return (
    <ProfileScreen
      onDone={() => {
        useOnboarding.getState().complete('profile');
        router.replace(nextOnboardingRoute(useOnboarding.getState()) ?? '/');
      }}
    />
  );
}
