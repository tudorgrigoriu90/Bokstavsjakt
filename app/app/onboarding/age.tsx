import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { AgeSheet } from '@/screens/onboarding/AgeSheet';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';

export default function OnboardingAgeRoute() {
  return (
    <Screen>
      <AgeSheet
        visible
        onAnswered={() => {
          useOnboarding.getState().complete('age');
          router.replace(nextOnboardingRoute(useOnboarding.getState()) ?? '/');
        }}
      />
    </Screen>
  );
}
