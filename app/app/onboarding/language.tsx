import { router } from 'expo-router';

import { LanguageScreen } from '@/screens/onboarding/LanguageScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';

export default function OnboardingLanguageRoute() {
  return (
    <LanguageScreen
      onDone={() => {
        useOnboarding.getState().complete('language');
        router.replace(nextOnboardingRoute(useOnboarding.getState()) ?? '/');
      }}
    />
  );
}
