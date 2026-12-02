import { router } from 'expo-router';
import { useState } from 'react';

import { IntroScreen } from '@/screens/onboarding/IntroScreen';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';

export default function OnboardingIntroRoute() {
  // Re-opened from Settings ("Så spelar du") once onboarding is done: just go back afterwards.
  const [replay] = useState(() => useOnboarding.getState().done.intro === true);
  return (
    <IntroScreen
      onDone={() => {
        if (replay && router.canGoBack()) {
          router.back();
          return;
        }
        useOnboarding.getState().complete('intro');
        router.replace(nextOnboardingRoute(useOnboarding.getState()) ?? '/');
      }}
    />
  );
}
