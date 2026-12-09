import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '../../components/Button';
import { Kubi } from '../../components/Kubi';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { LANGUAGE_FLAGS, LANGUAGE_NAMES, useLanguage, useT } from '../../i18n';
import { deviceLanguage } from '../../lib/deviceLanguage';
import {
  defaultGameLanguage,
  SELECTABLE_LANGUAGES,
  useSettings,
  type Language,
} from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';

export interface LanguageScreenProps {
  onDone: () => void;
  /** The phone's language, used as the first suggestion (tests pass their own). */
  suggested?: Language | null;
}

/**
 * The very first screen (BJ-351): pick Svenska or Română before the intro. The choice applies at
 * once, so the screen itself switches language, and it can be changed later in Settings. A flag
 * beside each language helps a player who reads neither (BJ-362).
 */
/** On the first screen the game country follows the language (OQ-70); it can be changed later. */
function pick(language: Language): void {
  const settings = useSettings.getState();
  settings.setLanguage(language);
  settings.setGameLanguage(defaultGameLanguage(useSettings.getState().language));
}

export function LanguageScreen({ onDone, suggested = deviceLanguage() }: LanguageScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing, radius, shape } = useTheme();

  useEffect(() => {
    if (suggested) pick(suggested);
  }, [suggested]);

  return (
    <Screen footer={<Button label={t('onboarding.language.continue')} onPress={onDone} />}>
      <View style={{ flex: 1, justifyContent: 'center', gap: spacing.lg }}>
        <View style={{ alignItems: 'center' }}>
          <Kubi pose="wink" size={112} accessibilityLabel={t('a11y.kubi')} />
        </View>
        <Text variant="h1" center accessibilityRole="header">
          {t('onboarding.language.title')}
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('settings.language')}
          style={{ gap: spacing.sm }}
        >
          {SELECTABLE_LANGUAGES.map((option) => {
            const selected = option === language;
            return (
              <Pressable
                key={option}
                testID={`language-${option}`}
                accessibilityRole="radio"
                accessibilityLabel={t(LANGUAGE_NAMES[option])}
                accessibilityState={{ checked: selected, selected }}
                onPress={() => pick(option)}
                style={{
                  minHeight: shape.minTouch + spacing.md,
                  paddingHorizontal: spacing.lg,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: selected ? 3 : 1,
                  borderColor: colors.outline,
                  backgroundColor: selected ? colors.surface : colors.surfaceAlt,
                }}
              >
                <Text variant="h2" importantForAccessibility="no" accessibilityElementsHidden>
                  {LANGUAGE_FLAGS[option]}
                </Text>
                <Text variant="h3">{t(LANGUAGE_NAMES[option])}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text center color="textMuted">
          {t('onboarding.language.body')}
        </Text>
      </View>
    </Screen>
  );
}
