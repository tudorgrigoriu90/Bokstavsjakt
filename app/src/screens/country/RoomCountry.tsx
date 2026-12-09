import type { RoomLanguage } from '@bokstavsjakt/game-core';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useGameLanguage } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { COUNTRY_FLAGS, countryName } from './country';

/**
 * The room's country in the lobby (BJ-359): flag and name always, plus a short note when it is
 * not the player's game country, so nobody is surprised that answers are checked in Romanian.
 */
export function RoomCountry({ language }: { language: RoomLanguage }) {
  const t = useT();
  const { spacing } = useTheme();
  const game = useGameLanguage();
  const country = countryName(t, language);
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
      {language === 'ro' ? (
        <Text variant="caption" color="textMuted">
          {t('country.diacritics')}
        </Text>
      ) : null}
    </View>
  );
}
