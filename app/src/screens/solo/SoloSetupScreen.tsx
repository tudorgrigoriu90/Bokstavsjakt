import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { ListRow, SectionHeader } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { labelText, useLanguage, useT } from '@/i18n';
import { BOT_LEVELS, MAX_BOTS, type BotLevel } from '@/solo/bots';
import {
  randomSoloLetter,
  resolveSoloCategories,
  SOLO_MAX_CATEGORIES,
  SOLO_MIN_CATEGORIES,
  SOLO_TIMES,
  soloCategories,
  soloLetterPool,
} from '@/solo/solo';
import { useGameLanguage } from '@/stores/settings';
import { useSolo } from '@/stores/solo';
import { useTheme } from '@/theme/useTheme';

export interface SoloSetupScreenProps {
  onBack: () => void;
  onStart: (letter: string) => void;
  onPassAndPlay?: () => void;
}

type LetterMode = 'random' | 'pick';

function CategoryPicker({ onClose }: { onClose: () => void }) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing } = useTheme();
  const lang = useGameLanguage();
  const { categoryIds, setCategoryIds } = useSolo();
  const [draft, setDraft] = useState(() =>
    resolveSoloCategories(categoryIds, lang).map((c) => c.id),
  );
  const all = useMemo(() => soloCategories(lang), [lang]);
  const toggle = (id: string) =>
    setDraft((d) =>
      d.includes(id) ? d.filter((x) => x !== id) : d.length < SOLO_MAX_CATEGORIES ? [...d, id] : d,
    );
  const valid = draft.length >= SOLO_MIN_CATEGORIES;
  return (
    <Dialog
      visible
      title={t('solo.pickCategoriesTitle')}
      body={t('solo.onlyDictionary')}
      onDismiss={onClose}
      dismissLabel={t('common.close')}
      actions={
        <>
          <Button variant="tertiary" label={t('common.cancel')} onPress={onClose} />
          <Button
            label={t('common.save')}
            disabled={!valid}
            onPress={() => {
              // Picks for the other country are kept for when the player switches back.
              const mine = new Set(all.map((c) => c.id));
              setCategoryIds([...categoryIds.filter((id) => !mine.has(id)), ...draft]);
              onClose();
            }}
          />
        </>
      }
    >
      <Text variant="label" color="textMuted" accessibilityLiveRegion="polite">
        {t('solo.selectedCount', { count: draft.length })}
      </Text>
      <FlatList
        style={{ maxHeight: 320 }}
        data={all}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => {
          const checked = draft.includes(item.id);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={labelText(item.name, language)}
              accessibilityState={{ checked }}
              onPress={() => toggle(item.id)}
              style={{
                minHeight: 48,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.outline,
              }}
            >
              <Text variant="bodyBold" importantForAccessibility="no">
                {checked ? '☑' : '☐' /* i18n-ignore: checkbox glyph */}
              </Text>
              <Text style={{ flex: 1 }}>{labelText(item.name, language)}</Text>
            </Pressable>
          );
        }}
      />
    </Dialog>
  );
}

/** Öva själv setup (docs/design/14-solo-practice.md): categories, time, letter, best score. */
export function SoloSetupScreen({ onBack, onStart, onPassAndPlay }: SoloSetupScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const lang = useGameLanguage();
  const { categoryIds, seconds, best, setSeconds, botCount, botLevel, setBotCount, setBotLevel } =
    useSolo();
  const levelLabel: Record<BotLevel, string> = {
    easy: t('solo.levelEasy'),
    medium: t('solo.levelMedium'),
    hard: t('solo.levelHard'),
  };
  const categories = resolveSoloCategories(categoryIds, lang);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mode, setMode] = useState<LetterMode>('random');
  const [picked, setPicked] = useState<string | null>(null);
  const canStart = mode === 'random' || picked !== null;

  return (
    <Screen
      header={<TopBar title={t('solo.title')} onBack={onBack} backLabel={t('a11y.back')} />}
      footer={
        <Button
          label={t('solo.start')}
          disabled={!canStart}
          onPress={() =>
            onStart(mode === 'pick' && picked ? picked : randomSoloLetter(undefined, lang))
          }
        />
      }
    >
      <ListRow
        label={t('solo.categories', { count: categories.length })}
        value={t('solo.change')}
        accessibilityLabel={t('solo.changeA11y', { count: categories.length })}
        onPress={() => setPickerOpen(true)}
      />
      <Text color="textMuted">
        {categories.map((c) => labelText(c.name, language)).join(' · ')}
      </Text>
      <SegmentedControl<string>
        label={t('solo.time')}
        value={String(seconds)}
        onChange={(v) => setSeconds(Number(v))}
        options={SOLO_TIMES.map((s) => ({
          value: String(s),
          label: t('solo.seconds', { count: s }),
        }))}
      />
      <SegmentedControl<LetterMode>
        label={t('solo.letter')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'random', label: t('solo.letterRandom') },
          { value: 'pick', label: t('solo.letterPick') },
        ]}
      />
      {mode === 'pick' ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t('solo.pickLetterTitle')}>
          <SectionHeader title={t('solo.pickLetterTitle')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {soloLetterPool(lang).map((letter) => {
              const selected = picked === letter;
              return (
                <Pressable
                  key={letter}
                  accessibilityRole="radio"
                  accessibilityLabel={t('a11y.letterTile', { letter })}
                  accessibilityState={{ checked: selected }}
                  onPress={() => setPicked(letter)}
                  style={{
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: radius.md,
                    borderWidth: 2,
                    borderColor: colors.outline,
                    backgroundColor: selected ? colors.secondary : colors.surface,
                  }}
                >
                  <Text variant="h3" color={selected ? 'onSecondary' : 'text'}>
                    {letter}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <SegmentedControl<string>
        label={t('solo.opponents')}
        value={String(botCount)}
        onChange={(v) => setBotCount(Number(v))}
        options={Array.from({ length: MAX_BOTS + 1 }, (_, n) => ({
          value: String(n),
          label: n === 0 ? t('solo.opponentsNone') : String(n),
        }))}
      />
      {botCount > 0 ? (
        <>
          <SegmentedControl<BotLevel>
            label={t('solo.level')}
            value={botLevel}
            onChange={setBotLevel}
            options={BOT_LEVELS.map((level) => ({ value: level, label: levelLabel[level] }))}
          />
          <Text variant="caption" color="textMuted">
            {t('solo.botsNote')}
          </Text>
        </>
      ) : null}
      <Text variant="bodyBold">{t('solo.best', { points: best })}</Text>
      {onPassAndPlay ? (
        <ListRow
          label={t('pass.entry')}
          value={t('pass.entryHint')}
          accessibilityLabel={t('pass.entryA11y')}
          onPress={onPassAndPlay}
        />
      ) : null}
      {pickerOpen ? <CategoryPicker onClose={() => setPickerOpen(false)} /> : null}
    </Screen>
  );
}
