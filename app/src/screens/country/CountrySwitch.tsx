import { useState } from 'react';
import { Pressable } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useGameLanguage } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { COUNTRY_FLAGS, switchCountry, useCountryName, useListedCountries } from './country';

/**
 * The flag button in Home's top bar (BJ-358, OQ-70): shows the game country and opens a sheet to
 * switch it. The UI language stays as it is; letters, categories, the daily challenge, seasons
 * and the store follow the country.
 */
export function CountrySwitch() {
  const t = useT();
  const { size } = useTheme();
  const lang = useGameLanguage();
  const [open, setOpen] = useState(false);
  const countryName = useCountryName();
  const listed = useListedCountries();
  const name = countryName(lang);
  return (
    <>
      <Pressable
        testID="country-switch"
        accessibilityRole="button"
        accessibilityLabel={t('country.switchA11y', { country: name })}
        onPress={() => setOpen(true)}
        style={{
          minWidth: size.tap,
          minHeight: size.tap,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text variant="h3" importantForAccessibility="no">
          {COUNTRY_FLAGS[lang]}
        </Text>
      </Pressable>
      <Sheet
        visible={open}
        title={t('country.title')}
        body={t('country.body')}
        onDismiss={() => setOpen(false)}
        dismissLabel={t('common.close')}
      >
        {listed.map(({ code: c }) => (
          <ListRow
            key={c}
            testID={`country-${c}`}
            label={`${COUNTRY_FLAGS[c]}  ${countryName(c)}`}
            accessibilityLabel={countryName(c)}
            value={c === lang ? t('country.current') : undefined}
            onPress={() => {
              setOpen(false);
              switchCountry(c);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
