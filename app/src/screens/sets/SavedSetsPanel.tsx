import { CATEGORY_NAME_MAX_LENGTH, MAX_SAVED_SETS } from '@bokstavsjakt/game-core';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';

import {
  deleteCategorySet,
  listCategorySets,
  saveCategorySet,
  type Category,
  type CategorySet,
  type SaveCategorySet,
} from '@/api/categorySets';
import { toApiError, type ApiErrorCode } from '@/api/errors';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { errorMessage, useLanguage, useT, type Translate } from '@/i18n';
import { LimitNote } from '@/pro/LimitNote';
import { useEntitlements } from '@/stores/entitlements';
import { useTheme } from '@/theme/useTheme';

export interface SavedSetsPanelProps {
  /** The picker's current selection ("Spara nuvarande", "Ersätt med nuvarande val"). */
  current: readonly Category[];
  /** True when the current selection differs from what was loaded; "Använd" then confirms. */
  hasUnsavedChanges: boolean;
  /** Loads a set's categories into the room settings. */
  onUse: (categories: Category[]) => void;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; sets: CategorySet[] };

type Sheet =
  | null
  | { kind: 'name'; set: CategorySet | null }
  | { kind: 'actions'; set: CategorySet }
  | { kind: 'confirmUse'; set: CategorySet }
  | { kind: 'confirmDelete'; set: CategorySet };

/** "Kopia av {name}", cut to the 30-character name limit. */
export function copyName(name: string, template: string): string {
  return template.replace('{name}', name).slice(0, CATEGORY_NAME_MAX_LENGTH).trimEnd();
}

/** `set_limit` gets the story's own wording (BJ-204 AC4); everything else the shared copy. */
function saveError(t: Translate, code: ApiErrorCode): string {
  return code === 'set_limit' ? t('savedSets.limit') : errorMessage(t, code);
}

/**
 * "Sparade" tab of the category picker (FR-062, docs/design/04). Pro saves, renames, replaces,
 * duplicates, deletes and reuses sets. Free players see the gentle note instead (FR-124). After a
 * refund the sets stay listed but cannot be used or edited; deleting still works (OQ-18).
 */
export function SavedSetsPanel({ current, hasUnsavedChanges, onUse }: SavedSetsPanelProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing, colors } = useTheme();
  const pro = useEntitlements((s) => s.pro);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [sheet, setSheet] = useState<Sheet>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchSets = useCallback(() => {
    listCategorySets().then(
      (sets) => setLoad({ status: 'ready', sets }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, []);
  useEffect(fetchSets, [fetchSets]);
  const retry = () => {
    setLoad({ status: 'loading' });
    fetchSets();
  };

  const upsert = (row: CategorySet) =>
    setLoad((prev) =>
      prev.status === 'ready'
        ? { status: 'ready', sets: [row, ...prev.sets.filter((s) => s.id !== row.id)] }
        : prev,
    );

  const save = async (req: SaveCategorySet, inDialog: boolean): Promise<boolean> => {
    setBusy(true);
    try {
      upsert(await saveCategorySet(req));
      showToast(t('savedSets.saved'), 'success');
      return true;
    } catch (err) {
      const text = saveError(t, toApiError(err).code);
      if (inDialog) setNameError(text);
      else showToast(text, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openName = (set: CategorySet | null) => {
    setName(set?.name ?? '');
    setNameError(null);
    setSheet({ kind: 'name', set });
  };

  const submitName = async (set: CategorySet | null) => {
    const trimmed = name.trim();
    const req: SaveCategorySet = set
      ? { id: set.id, name: trimmed, categories: set.categories }
      : { name: trimmed, categories: [...current] };
    if (await save(req, true)) setSheet(null);
  };

  const use = (set: CategorySet) => {
    if (hasUnsavedChanges) setSheet({ kind: 'confirmUse', set });
    else onUse(set.categories);
  };

  const remove = async (set: CategorySet) => {
    setSheet(null);
    try {
      await deleteCategorySet(set.id);
      setLoad((prev) =>
        prev.status === 'ready'
          ? { status: 'ready', sets: prev.sets.filter((s) => s.id !== set.id) }
          : prev,
      );
      showToast(t('savedSets.deleted'), 'success');
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(language === 'sv' ? 'sv-SE' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Stockholm',
    });

  if (load.status === 'loading') {
    return <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  }
  if (load.status === 'error') {
    return (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityLiveRegion="polite">{errorMessage(t, load.code)}</Text>
        <Button variant="secondary" label={t('common.retry')} onPress={retry} />
      </View>
    );
  }

  const { sets } = load;
  if (!pro && sets.length === 0) {
    return <LimitNote limit="saved_sets" where={{ screen: 'categoryPicker' }} />;
  }

  const close = () => setSheet(null);
  const dialogCommon = { visible: true, onDismiss: close, dismissLabel: t('common.close') };

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <Text
        variant="label"
        color="textMuted"
        accessibilityLabel={t('savedSets.counterA11y', { count: sets.length, max: MAX_SAVED_SETS })}
      >
        {t('savedSets.counter', { count: sets.length, max: MAX_SAVED_SETS })}
      </Text>
      {!pro ? <LimitNote limit="saved_sets" where={{ screen: 'categoryPicker' }} /> : null}
      <FlatList
        data={sets}
        keyExtractor={(s) => s.id}
        ListEmptyComponent={<Text>{t('savedSets.empty')}</Text>}
        renderItem={({ item }) => (
          <View
            style={{
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              borderBottomWidth: 1,
              borderBottomColor: colors.outline,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{item.name}</Text>
              <Text variant="caption" color="textMuted">
                {t('savedSets.meta', {
                  count: item.categories.length,
                  date: formatDate(item.updatedAt),
                })}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('savedSets.moreA11y', { name: item.name })}
              onPress={() => setSheet({ kind: 'actions', set: item })}
              hitSlop={8}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text importantForAccessibility="no">{'⋮' /* i18n-ignore: menu glyph */}</Text>
            </Pressable>
            <Button
              variant="tertiary"
              label={t('savedSets.use')}
              accessibilityLabel={t('savedSets.useA11y', { name: item.name })}
              disabled={!pro}
              onPress={() => use(item)}
            />
          </View>
        )}
      />
      {pro ? (
        <Button
          variant="secondary"
          label={t('savedSets.saveCurrent')}
          onPress={() => openName(null)}
        />
      ) : null}

      {sheet?.kind === 'name' ? (
        <Dialog
          {...dialogCommon}
          title={sheet.set ? t('savedSets.rename') : t('savedSets.saveCurrent')}
          actions={
            <>
              <Button variant="secondary" label={t('common.cancel')} onPress={close} />
              <Button
                label={t('common.save')}
                disabled={name.trim().length === 0 || busy}
                loading={busy}
                onPress={() => void submitName(sheet.set)}
              />
            </>
          }
        >
          <TextField
            label={t('savedSets.name')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setNameError(null);
            }}
            maxLength={CATEGORY_NAME_MAX_LENGTH}
            showCounter
            error={nameError}
            autoFocus
          />
        </Dialog>
      ) : null}

      {sheet?.kind === 'actions' ? (
        <Dialog
          {...dialogCommon}
          title={sheet.set.name}
          actions={
            <>
              {pro ? (
                <>
                  <Button
                    variant="secondary"
                    label={t('savedSets.rename')}
                    onPress={() => openName(sheet.set)}
                  />
                  <Button
                    variant="secondary"
                    label={t('savedSets.replace')}
                    onPress={() => {
                      close();
                      void save(
                        { id: sheet.set.id, name: sheet.set.name, categories: [...current] },
                        false,
                      );
                    }}
                  />
                  <Button
                    variant="secondary"
                    label={t('savedSets.duplicate')}
                    onPress={() => {
                      close();
                      void save(
                        {
                          name: copyName(sheet.set.name, t('savedSets.copyOf')),
                          categories: sheet.set.categories,
                        },
                        false,
                      );
                    }}
                  />
                </>
              ) : null}
              <Button
                variant="danger"
                label={t('savedSets.delete')}
                onPress={() => setSheet({ kind: 'confirmDelete', set: sheet.set })}
              />
            </>
          }
        />
      ) : null}

      {sheet?.kind === 'confirmUse' ? (
        <Dialog
          {...dialogCommon}
          title={t('savedSets.replaceTitle')}
          body={t('savedSets.replaceBody')}
          actions={
            <>
              <Button variant="secondary" label={t('common.cancel')} onPress={close} />
              <Button
                label={t('savedSets.replaceConfirm')}
                onPress={() => {
                  close();
                  onUse(sheet.set.categories);
                }}
              />
            </>
          }
        />
      ) : null}

      {sheet?.kind === 'confirmDelete' ? (
        <Dialog
          {...dialogCommon}
          title={t('savedSets.deleteTitle', { name: sheet.set.name })}
          body={t('savedSets.deleteBody')}
          actions={
            <>
              <Button variant="secondary" label={t('common.cancel')} onPress={close} />
              <Button
                variant="danger"
                label={t('savedSets.deleteConfirm')}
                onPress={() => void remove(sheet.set)}
              />
            </>
          }
        />
      ) : null}
    </View>
  );
}
