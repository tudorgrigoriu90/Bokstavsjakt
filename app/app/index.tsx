import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { APP_NAME } from '@/config/brand';
import { useT } from '@/i18n';

export default function Home() {
  const t = useT();
  return (
    <Screen>
      <Text variant="display" accessibilityRole="header">
        {APP_NAME}
      </Text>
      <Text color="textMuted">{t('home.tagline')}</Text>
    </Screen>
  );
}
