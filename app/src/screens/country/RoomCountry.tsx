import { View } from 'react-native';

import { Text } from '@/components/Text';
import { countryOf, diacriticsExamples, roomCountry } from '@/countries';
import { useT } from '@/i18n';
import { useGameLanguage } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { COUNTRY_FLAGS, useCountryName } from './country';

/**
 * The room's country in the lobby (BJ-359): flag and name always, plus a short note when it is
 * not the player's game country, so nobody is surprised that answers are checked in Romanian, and
 * the country's "diacritics are optional" examples when the registry has some (BJ-425).
 */
export function RoomCountry({ language: code }: { language: string }) {
  const t = useT();
  const { spacing } = useTheme();
  const game = useGameLanguage();
  const countryName = useCountryName();
  const language = roomCountry(code);
  const country = countryName(language);
  const examples = diacriticsExamples(countryOf(language));
  return (
    <View testID="room-country" style={{ gap: spacing.xs }}>
      <Text variant="bodyBold" accessibilityLabel={t('country.roomA11y', { country })}>
        {t('country.room', { flag: COUNTRY_FLAGS[language], country })}
      </Text>
      {language !== game ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('country.otherRoom', { country })}
        </Text>
      ) : null}
      {examples !== null ? (
        <Text variant="caption" color="textMuted">
          {t('country.diacritics', { examples })}
        </Text>
      ) : null}
    </View>
  );
}
