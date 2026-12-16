import type { ContentLang } from '@bokstavsjakt/content';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { openExternal } from '@/lib/openExternal';
import { exampleWords, searchUrl } from '@/solo/examples';
import { useTheme } from '@/theme/useTheme';

import { Text } from './Text';

export interface ExampleWordsProps {
  /** The category's word list (`Category.dict`); none means no examples. */
  dict: string | null;
  letter: string;
  /** The game country: its word lists and the language of the search. */
  lang: ContentLang;
}

/**
 * Under a category the player left empty or got wrong (BJ-485, owner request 2026-12-16): two or
 * three words from the game's word lists, each a link to a Google search for the word in the
 * country's language, so the player learns something from a miss.
 */
export function ExampleWords({ dict, letter, lang }: ExampleWordsProps) {
  const t = useT();
  const { spacing, size } = useTheme();
  const words = exampleWords(dict, letter, lang);
  if (words.length === 0) return null;
  return (
    <View
      testID="example-words"
      style={{
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: spacing.md,
      }}
    >
      <Text variant="caption" color="textMuted">
        {t('examples.label')}
      </Text>
      {words.map((word) => (
        <Pressable
          key={word}
          accessibilityRole="link"
          accessibilityLabel={t('examples.searchA11y', { word })}
          onPress={() => void openExternal(searchUrl(word, lang))}
          hitSlop={8}
          style={{ minHeight: size.tap, justifyContent: 'center' }}
        >
          <Text color="link" style={{ textDecorationLine: 'underline' }}>
            {word}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
