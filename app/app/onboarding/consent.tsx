import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { ConsentSheet } from '@/screens/onboarding/ConsentSheet';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';

export default function OnboardingConsentRoute() {
  return (
    <Screen>
      <ConsentSheet
        visible
        onAnswered={() => {
          useOnboarding.getState().complete('consent');
          router.replace(nextOnboardingRoute(useOnboarding.getState()) ?? '/');
        }}
      />
    </Screen>
  );
}
