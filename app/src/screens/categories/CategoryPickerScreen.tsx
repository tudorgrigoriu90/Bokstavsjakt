import { MAX_CATEGORIES, MIN_CATEGORIES, type Category } from '@bokstavsjakt/game-core';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, View } from 'react-native';

import { roomCountry } from '@/countries';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { Screen } from '../../components/Screen';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Sheet } from '../../components/Sheet';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { TopBar } from '../../components/TopBar';
import { labelText, useLanguage, useT } from '../../i18n';
import { DownloadAppLink } from '../../pro/DownloadApp';
import { LimitNote } from '../../pro/LimitNote';
import { purchasesAvailable } from '../../pro/upsell';
import { SavedSetsPanel } from '../sets/SavedSetsPanel';
import { useEntitlements } from '../../stores/entitlements';
import { useRoomDraft } from '../../stores/roomDraft';
import { useTheme } from '../../theme/useTheme';
import { useFeatureFlag } from '../../version/appVersion';
import { CustomCategoriesPanel } from './CustomCategoriesPanel';
import {
  filterGroups,
  itemIndex,
  lockedIds,
  moveBy,
  pairs,
  pickerGroups,
  shuffleSelection,
  toRoomCategory,
  withoutClubPreviews,
  type GroupFilter,
  type PickerGroup,
  type PickerItem,
} from './catalogue';

type Tab = 'library' | 'custom' | 'saved';

const FILTERS: readonly Exclude<GroupFilter, null>[] = [
  'klassiker',
  'sverige',
  'mat',
  'kultur',
  'sport',
  'vardag',
  'natur',
  'kluriga',
  'packs',
  'seasons',
];

export interface CategoryPickerScreenProps {
  /** Called after "Klar" has written the selection to the room draft. */
  onDone: () => void;
  /** Back without saving. */
  onBack: () => void;
  /** Random source for "Slumpa" (tests pass a seeded one). */
  rng?: () => number;
  /** Clock for seasonal windows. */
  now?: () => Date;
}

/**
 * Category picker (docs/design/04, FR-060): pick by theme, search or "Slumpa"; 3–15 selected,
 * reorderable. Packs and seasonal sets show their lock state from `get_entitlements`. Edits a
 * copy of the room draft's categories and writes it back on "Klar".
 */
export function CategoryPickerScreen({
  onDone,
  onBack,
  rng = Math.random,
  now = () => new Date(),
}: CategoryPickerScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing, colors } = useTheme();
  const pro = useEntitlements((s) => s.pro);
  const packs = useEntitlements((s) => s.packs);
  const allPacks = useEntitlements((s) => s.allPacks);
  const entitlementsLoaded = useEntitlements((s) => s.loaded);
  // The room's language decides the library, packs and seasons on offer (OQ-70).
  const lang = roomCountry(useRoomDraft((s) => s.settings.language));
  const [selected, setSelected] = useState<Category[]>(
    () => useRoomDraft.getState().settings.categories,
  );
  // What the selection was last loaded from (the draft or a saved set), for "Använd" confirms.
  const [loaded, setLoaded] = useState<readonly Category[]>(selected);
  const [tab, setTab] = useState<Tab>('library');
  const [query, setQuery] = useState('');
  const [customSeed, setCustomSeed] = useState('');
  const [filter, setFilter] = useState<GroupFilter>(null);
  const [lockedGroup, setLockedGroup] = useState<PickerGroup | null>(null);
  const [moving, setMoving] = useState<number | null>(null);

  useEffect(() => {
    if (!useEntitlements.getState().loaded) void useEntitlements.getState().refresh();
  }, []);

  // Seasonal windows are judged once per visit.
  const [today] = useState(now);
  const seasonalOverride = useFeatureFlag('seasonalOverride');
  const schoolPacks = useFeatureFlag('schoolPacks');
  const groups = useMemo(
    () => pickerGroups({ pro, packs, allPacks }, today, seasonalOverride, lang, schoolPacks),
    [pro, packs, allPacks, today, seasonalOverride, lang, schoolPacks],
  );
  const index = useMemo(() => itemIndex(groups), [groups]);
  const locked = useMemo(() => lockedIds(groups), [groups]);
  // Lock state is judged on every group; only the list hides the Club previews.
  const clubPreview = useFeatureFlag('club');
  const visible = useMemo(
    () => filterGroups(clubPreview ? groups : withoutClubPreviews(groups), query, filter, lang),
    [groups, clubPreview, query, filter, lang],
  );
  const selectedIds = new Set(selected.map((c) => c.id));
  const count = selected.length;
  const dirty = JSON.stringify(selected) !== JSON.stringify(loaded);
  const atMax = count >= MAX_CATEGORIES;
  const tooFew = count < MIN_CATEGORIES;

  const themeTitle = (f: string) => {
    const group = groups.find((g) => g.key === `theme:${f}`);
    return group ? labelText(group.title, language) : f;
  };
  const displayName = (c: Category) => {
    const item = c.custom || c.id === null ? undefined : index.get(c.id);
    return item ? labelText(item.name, language) : c.name;
  };
  // Selected categories this host cannot use (a draft or saved set from before a refund, a closed
  // season). Only judged once get_entitlements has answered; the server rejects them anyway.
  const isLocked = (c: Category) => entitlementsLoaded && c.id !== null && locked.has(c.id);
  const lockedSelected = selected.filter(isLocked);

  const toggle = (item: PickerItem) =>
    setSelected((s) =>
      s.some((c) => c.id === item.id)
        ? s.filter((c) => c.id !== item.id)
        : s.length < MAX_CATEGORIES
          ? [...s, toRoomCategory(item, lang)]
          : s,
    );
  const removeAt = (i: number) => setSelected((s) => s.filter((_, j) => j !== i));
  const move = (i: number, delta: number) => setSelected((s) => moveBy(s, i, delta));

  const openStore = () => {
    setLockedGroup(null);
    router.push({ pathname: '/store', params: { from: 'limit' } });
  };

  const done = () => {
    useRoomDraft.getState().update({ categories: selected });
    onDone();
  };

  const selectedBlock = (
    <View style={{ gap: spacing.xs, paddingVertical: spacing.sm }}>
      <Text variant="label" color="textMuted">
        {t('categories.selected')}
      </Text>
      <View
        testID="selected-chips"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}
      >
        {selected.map((c, i) => {
          const name = displayName(c);
          return (
            <Chip
              key={`${c.id ?? 'custom'}:${c.name}`}
              label={name}
              selected
              trailing={'✕' /* i18n-ignore: remove glyph */}
              accessibilityLabel={t('categories.chipA11y', { name })}
              accessibilityActions={[
                ...(i > 0 ? [{ name: 'moveUp', label: t('categories.moveUp') }] : []),
                ...(i < count - 1 ? [{ name: 'moveDown', label: t('categories.moveDown') }] : []),
              ]}
              onAccessibilityAction={(e) => move(i, e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
              onPress={() => removeAt(i)}
              onLongPress={() => setMoving(i)}
            />
          );
        })}
      </View>
      {atMax ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('categories.max')}
        </Text>
      ) : null}
      {lockedSelected.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text color="dangerText" accessibilityLiveRegion="polite">
            {t('categories.lockedSelected', {
              names: lockedSelected.map(displayName).join(', '),
            })}
          </Text>
          <Button
            variant="tertiary"
            label={t('categories.removeLocked')}
            onPress={() => setSelected((s) => s.filter((c) => !isLocked(c)))}
          />
        </View>
      ) : null}
    </View>
  );

  const groupHeader = (g: PickerGroup) => {
    const badge =
      g.kind === 'pack' || g.kind === 'club' ? (
        <Badge
          label={
            !g.locked
              ? t('categories.pack.owned')
              : g.kind === 'club'
                ? t('categories.club.badge')
                : t('categories.pack.locked')
          }
          variant={g.locked ? 'count' : 'known'}
        />
      ) : g.kind === 'season' ? (
        <Badge label={t('categories.season')} variant="override" />
      ) : null;
    const title = labelText(g.title, language);
    const row = (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: spacing.md,
          paddingBottom: spacing.xs,
          backgroundColor: colors.background,
        }}
      >
        <Text variant="h3" style={{ flex: 1 }}>
          {title}
        </Text>
        {g.locked ? (
          <Text importantForAccessibility="no">{'🔒' /* i18n-ignore: lock glyph */}</Text>
        ) : null}
        {badge}
      </View>
    );
    if (!g.locked) {
      return (
        <View
          accessibilityRole="header"
          accessible
          accessibilityLabel={
            g.kind === 'pack' || g.kind === 'club'
              ? t('categories.pack.ownedA11y', { name: title })
              : title
          }
        >
          {row}
        </View>
      );
    }
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('categories.lockedA11y', { name: title })}
        onPress={() => setLockedGroup(g)}
        style={{ minHeight: 48 }}
      >
        {row}
      </Pressable>
    );
  };

  const cell = (item: PickerItem) => {
    const checked = selectedIds.has(item.id);
    const disabled = !checked && atMax;
    return (
      <Pressable
        key={item.id}
        accessibilityRole="checkbox"
        accessibilityLabel={labelText(item.name, language)}
        accessibilityState={{ checked, disabled }}
        accessibilityHint={disabled ? t('categories.max') : undefined}
        disabled={disabled}
        onPress={() => toggle(item)}
        style={{
          flex: 1,
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <Text variant="bodyBold" importantForAccessibility="no">
          {checked ? '☑' : '☐' /* i18n-ignore: checkbox glyph */}
        </Text>
        <Text style={{ flex: 1 }}>{labelText(item.name, language)}</Text>
      </Pressable>
    );
  };

  const libraryHeader = (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={t('categories.search')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType="search"
        testID="category-search"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.xs }}>
          {[
            null,
            ...FILTERS.filter((f) => f !== 'packs' || groups.some((g) => g.kind === 'pack')),
          ].map((f) => (
            <Chip
              key={f ?? 'all'}
              role="radio"
              label={
                f === null
                  ? t('categories.filter.all')
                  : f === 'packs'
                    ? t('categories.filter.packs')
                    : f === 'seasons'
                      ? t('categories.filter.seasons')
                      : themeTitle(f)
              }
              selected={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </View>
      </ScrollView>
      {selectedBlock}
    </View>
  );

  const noHits = (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
      <Text accessibilityLiveRegion="polite">
        {t('categories.noHits', { query: query.trim() })}
      </Text>
      {query.trim() !== '' ? (
        <Button
          variant="tertiary"
          label={t('categories.addAsCustom')}
          onPress={() => {
            setCustomSeed(query.trim());
            setTab('custom');
          }}
        />
      ) : null}
    </View>
  );

  const body =
    tab === 'library' ? (
      <SectionList
        testID="category-list"
        style={{ flex: 1 }}
        sections={visible.map((g) => ({ group: g, data: g.locked ? [] : pairs(g.items) }))}
        keyExtractor={(row) => row.map((i) => i.id).join('|')}
        renderSectionHeader={({ section }) => groupHeader(section.group)}
        renderItem={({ item: row }) => (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {row.map(cell)}
            {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        )}
        ListHeaderComponent={libraryHeader}
        ListEmptyComponent={noHits}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
      />
    ) : tab === 'saved' ? (
      <View style={{ flex: 1, paddingTop: spacing.sm }}>
        <SavedSetsPanel
          current={selected}
          hasUnsavedChanges={dirty}
          onUse={(categories) => {
            // A set saved for another country keeps only its own categories (OQ-71).
            const usable = categories.filter((c) => c.custom || (c.id !== null && index.has(c.id)));
            setSelected(usable);
            setLoaded(usable);
          }}
        />
      </View>
    ) : (
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {selectedBlock}
        <CustomCategoriesPanel
          key={customSeed}
          selected={selected}
          groups={groups}
          pro={pro}
          lang={lang}
          initialText={customSeed}
          onAdd={(c) => setSelected((s) => [...s, c])}
          onRemove={removeAt}
          onPickLibrary={(item) =>
            setSelected((s) =>
              s.some((c) => c.id === item.id) ? s : [...s, toRoomCategory(item, lang)],
            )
          }
        />
      </ScrollView>
    );

  return (
    <>
      <Screen
        scroll={false}
        header={
          <TopBar
            title={t('categories.title')}
            onBack={onBack}
            backLabel={t('a11y.back')}
            right={
              <Text
                variant="bodyBold"
                accessibilityLiveRegion="polite"
                accessibilityLabel={t('categories.countA11y', { count })}
              >
                {t('categories.count', { count })}
              </Text>
            }
          />
        }
        footer={
          <View style={{ gap: spacing.xs }}>
            {tooFew ? (
              <Text color="dangerText" accessibilityLiveRegion="polite">
                {t('categories.min')}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                variant="secondary"
                label={t('categories.random')}
                onPress={() => setSelected((s) => shuffleSelection(s, rng, lang))}
                style={{ flex: 1 }}
              />
              <Button
                label={t('categories.done', { count })}
                disabled={tooFew}
                accessibilityHint={tooFew ? t('categories.min') : undefined}
                onPress={done}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        }
      >
        <SegmentedControl<Tab>
          label={t('categories.tab.label')}
          options={[
            { value: 'library', label: t('categories.tab.library') },
            { value: 'custom', label: t('categories.tab.custom') },
            { value: 'saved', label: t('categories.tab.saved') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {body}
      </Screen>
      <Sheet
        visible={lockedGroup !== null}
        title={lockedGroup ? labelText(lockedGroup.title, language) : ''}
        body={lockedGroup?.description ? labelText(lockedGroup.description, language) : undefined}
        onDismiss={() => setLockedGroup(null)}
        dismissLabel={t('common.close')}
        testID="locked-sheet"
      >
        {lockedGroup?.kind === 'season' && lockedGroup.window ? (
          <Text color="textMuted">{t('categories.seasonLocked', lockedGroup.window)}</Text>
        ) : null}
        {lockedGroup ? (
          <Text color="textMuted">
            {lockedGroup.items.map((i) => labelText(i.name, language)).join(' · ')}
          </Text>
        ) : null}
        {lockedGroup?.kind === 'club' ? (
          <Text color="textMuted">{t('categories.club.locked')}</Text>
        ) : null}
        {lockedGroup?.kind === 'pack' ? (
          <LimitNote limit="pack" where={{ screen: 'categoryPicker' }} onReadMore={openStore} />
        ) : null}
        {lockedGroup?.kind === 'season' && purchasesAvailable() ? (
          <Button variant="link" label={t('upsell.readMore')} onPress={openStore} />
        ) : null}
        {lockedGroup?.kind === 'season' && !purchasesAvailable() ? <DownloadAppLink /> : null}
        <Button variant="tertiary" label={t('common.close')} onPress={() => setLockedGroup(null)} />
      </Sheet>
      <Sheet
        visible={moving !== null}
        title={moving === null ? '' : displayName(selected[moving] as Category)}
        onDismiss={() => setMoving(null)}
        dismissLabel={t('common.close')}
        testID="move-sheet"
      >
        <Button
          variant="tertiary"
          label={t('categories.moveUp')}
          disabled={moving === 0}
          onPress={() => {
            if (moving !== null) move(moving, -1);
            setMoving(null);
          }}
        />
        <Button
          variant="tertiary"
          label={t('categories.moveDown')}
          disabled={moving === count - 1}
          onPress={() => {
            if (moving !== null) move(moving, 1);
            setMoving(null);
          }}
        />
        <Button
          variant="danger"
          label={t('categories.remove')}
          onPress={() => {
            if (moving !== null) removeAt(moving);
            setMoving(null);
          }}
        />
      </Sheet>
    </>
  );
}
