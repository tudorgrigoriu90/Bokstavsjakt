import { Redirect } from 'expo-router';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { APP_NAME } from '@/config/brand';
import { useT } from '@/i18n';
import { nextOnboardingRoute, useOnboarding } from '@/stores/onboarding';
import { useAgeConfirmed } from '@/stores/session';

export default function Home() {
  const t = useT();
  const ageConfirmed = useAgeConfirmed();
  const next = useOnboarding((s) => nextOnboardingRoute(s, { ageConfirmed }));
  if (next) return <Redirect href={next} />;
  return (
    <Screen>
      <Text variant="h1" accessibilityRole="header">
        {APP_NAME}
      </Text>
      <Text color="textMuted">{t('home.tagline')}</Text>
    </Screen>
  );
}
