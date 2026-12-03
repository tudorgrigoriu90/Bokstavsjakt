import { alphabet, defaultPool, type RoomLanguage } from '@bokstavsjakt/game-core';
import { Pressable, View } from 'react-native';

import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Text } from '../../components/Text';
import { useT } from '../../i18n';
import { useTheme } from '../../theme/useTheme';

export interface LetterSheetProps {
  visible: boolean;
  language: RoomLanguage;
  letters: readonly string[];
  onChange: (letters: string[]) => void;
  onClose: () => void;
}

/** "Bokstäver i potten" (docs/design/03): one 48 dp checkbox chip per letter, Å Ä Ö included. */
export function LetterSheet({ visible, language, letters, onChange, onClose }: LetterSheetProps) {
  const t = useT();
  const { colors, spacing, radius, border, size } = useTheme();
  const all = alphabet(language);
  const toggle = (letter: string) => {
    const next = letters.includes(letter)
      ? letters.filter((l) => l !== letter)
      : all.filter((l) => l === letter || letters.includes(l));
    onChange(next);
  };
  return (
    <Sheet
      visible={visible}
      title={t('createRoom.letters.title')}
      onDismiss={onClose}
      dismissLabel={t('common.close')}
      testID="letter-sheet"
    >
      <Text accessibilityLiveRegion="polite" color="textMuted">
        {t('createRoom.letters.selected', { count: letters.length })}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {all.map((letter) => {
          const on = letters.includes(letter);
          return (
            <Pressable
              key={letter}
              accessibilityRole="checkbox"
              accessibilityLabel={letter}
              accessibilityState={{ checked: on }}
              onPress={() => toggle(letter)}
              style={{
                width: size.tap,
                height: size.tap,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.sm,
                borderWidth: border.thin,
                borderColor: colors.outline,
                backgroundColor: on ? colors.secondary : colors.surface,
              }}
            >
              <Text variant="h3" color={on ? 'onSecondary' : 'textMuted'}>
                {letter}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Button
        variant="link"
        label={t('createRoom.letters.reset')}
        onPress={() => onChange(defaultPool(language))}
      />
      <Button label={t('common.done')} onPress={onClose} />
    </Sheet>
  );
}
