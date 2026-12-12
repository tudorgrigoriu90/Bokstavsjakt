import type { ContentLang } from '@bokstavsjakt/content';
import {
  CATEGORY_NAME_MAX_LENGTH,
  FREE_CUSTOM_CATEGORY_LIMIT,
  MAX_CATEGORIES,
  type Category,
} from '@bokstavsjakt/game-core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../components/Button';
import { ListRow } from '../../components/ListRow';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { labelText, useLanguage, useT, type TKey } from '../../i18n';
import { LimitNote } from '../../pro/LimitNote';
import { useTheme } from '../../theme/useTheme';
import type { PickerGroup, PickerItem } from './catalogue';
import { checkCustomName, customLimit, type CustomCheck } from './customCategory';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

export interface CustomCategoriesPanelProps {
  selected: readonly Category[];
  groups: readonly PickerGroup[];
  pro: boolean;
  /** The room's language (OQ-69, OQ-70). */
  lang?: ContentLang;
  /** Text carried over from a search without hits. */
  initialText?: string;
  onAdd: (category: Category) => void;
  onRemove: (index: number) => void;
  /** Selects the library category that has the typed name. */
  onPickLibrary: (item: PickerItem) => void;
}

type Failure = Extract<CustomCheck, { ok: false }>;

const MESSAGES: Record<Exclude<Failure['problem'], 'library'>, TKey> = {
  length: 'categories.custom.length',
  max: 'categories.max',
  limit: 'error.custom_category_limit',
  duplicate: 'categories.duplicate',
  profanity: 'error.profanity',
};

/**
 * "Egna" tab of the category picker (docs/design/04, BJ-202, FR-061): the host's own categories.
 * Free hosts get 3 per room with a calm counter, and at the limit the field locks with the
 * gentle LimitNote (never a modal, never during play); Pro is unlimited within 15 in total.
 * Names follow the server rules (2–30 characters, unique incl. library names, no profanity),
 * which the server checks again.
 */
export function CustomCategoriesPanel({
  selected,
  groups,
  pro,
  lang = DEFAULT_GAME_LANGUAGE,
  initialText = '',
  onAdd,
  onRemove,
  onPickLibrary,
}: CustomCategoriesPanelProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing } = useTheme();
  const [text, setText] = useState(initialText);
  const [failure, setFailure] = useState<Failure | null>(null);

  const customs = selected.map((c, index) => ({ c, index })).filter(({ c }) => c.custom);
  const limit = customLimit(pro);
  const atLimit = limit !== null && customs.length >= limit;
  const full = selected.length >= MAX_CATEGORIES;
  const locked = atLimit || full;

  const add = () => {
    const result = checkCustomName(text, selected, groups, pro, lang);
    if (result.ok) {
      onAdd(result.category);
      setText('');
      setFailure(null);
    } else {
      setFailure(result);
    }
  };

  const message = (f: Failure): string =>
    f.problem === 'library'
      ? t(f.locked ? 'categories.custom.inPack' : 'categories.custom.inLibrary', {
          name: labelText(f.item.name, language),
        })
      : t(MESSAGES[f.problem]);

  return (
    <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
      <TextField
        label={t('categories.custom.label')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setFailure(null);
        }}
        onSubmitEditing={add}
        editable={!locked}
        maxLength={CATEGORY_NAME_MAX_LENGTH}
        showCounter
        returnKeyType="done"
        hint={t('categories.custom.help')}
        testID="custom-field"
      />
      <Button
        variant="secondary"
        label={t('categories.custom.add')}
        disabled={locked || text.trim() === ''}
        onPress={add}
      />
      {failure ? (
        <View style={{ gap: spacing.xs }}>
          <Text testID="custom-error" color="dangerText" accessibilityLiveRegion="assertive">
            {`⚠ ${message(failure)}` /* i18n-ignore: warning glyph */}
          </Text>
          {failure.problem === 'library' && !failure.locked ? (
            <Button
              variant="link"
              label={t('categories.custom.useLibrary', {
                name: labelText(failure.item.name, language),
              })}
              onPress={() => {
                onPickLibrary(failure.item);
                setText('');
                setFailure(null);
              }}
            />
          ) : null}
        </View>
      ) : null}

      {limit === null ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('categories.custom.proCount', { count: customs.length })}
        </Text>
      ) : (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('categories.custom.count', { count: customs.length })}
        </Text>
      )}
      {limit !== null && customs.length > limit ? (
        <Text color="textMuted">
          {t('categories.custom.overLimit', { count: customs.length - limit })}
        </Text>
      ) : null}
      {atLimit ? (
        <LimitNote
          limit="custom_categories"
          where={{ screen: 'categoryPicker' }}
          max={FREE_CUSTOM_CATEGORY_LIMIT}
        />
      ) : null}
      {full && !atLimit ? <Text color="textMuted">{t('categories.max')}</Text> : null}

      {customs.length === 0 ? (
        <Text color="textMuted">{t('categories.custom.empty')}</Text>
      ) : (
        <View accessibilityRole="list">
          {customs.map(({ c, index }) => (
            <ListRow
              key={`${index}:${c.name}`}
              label={c.name}
              trailing="none"
              right={
                <Button
                  variant="link"
                  label={t('categories.remove')}
                  accessibilityLabel={t('categories.custom.removeA11y', { name: c.name })}
                  onPress={() => onRemove(index)}
                />
              }
            />
          ))}
        </View>
      )}
    </View>
  );
}
