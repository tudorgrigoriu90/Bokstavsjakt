import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { listBlocks, setBlock, type BlockEntry } from '@/api/blocks';
import { toApiError, type ApiErrorCode } from '@/api/errors';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; blocks: BlockEntry[] };

/** Blocked and muted players with "Ta bort blockering" / "Sluta tysta" (FR-091, FR-110). */
export function BlockedScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);

  const fetchBlocks = useCallback(() => {
    listBlocks().then(
      (blocks) => setLoad({ status: 'ready', blocks }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, []);
  useEffect(fetchBlocks, [fetchBlocks]);
  const retry = () => {
    setLoad({ status: 'loading' });
    fetchBlocks();
  };

  const remove = async (entry: BlockEntry) => {
    setBusy(entry.userId);
    try {
      await setBlock(entry.userId, null);
      setLoad((prev) =>
        prev.status === 'ready'
          ? { status: 'ready', blocks: prev.blocks.filter((b) => b.userId !== entry.userId) }
          : prev,
      );
      showToast(t('settings.unblocked', { name: entry.nickname }), 'success');
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
    } finally {
      setBusy(null);
    }
  };

  let body;
  if (load.status === 'loading') {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.text} />;
  } else if (load.status === 'error') {
    body = (
      <View style={{ gap: spacing.md }}>
        <Text>{errorMessage(t, load.code)}</Text>
        <Button variant="secondary" label={t('common.retry')} onPress={retry} />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={load.blocks}
        keyExtractor={(b) => b.userId}
        ListEmptyComponent={<Text color="textMuted">{t('settings.blockedEmpty')}</Text>}
        renderItem={({ item }) => (
          <View
            style={{
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              borderBottomWidth: 1,
              borderBottomColor: colors.outline,
              paddingVertical: spacing.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{item.nickname}</Text>
              <Text variant="caption" color="textMuted">
                {item.kind === 'block'
                  ? t('settings.blockedKindBlock')
                  : t('settings.blockedKindMute')}
              </Text>
            </View>
            <Button
              variant="tertiary"
              style={{ alignSelf: 'auto' }}
              loading={busy === item.userId}
              label={item.kind === 'block' ? t('settings.unblock') : t('settings.unmute')}
              accessibilityLabel={
                item.kind === 'block'
                  ? t('settings.unblockA11y', { name: item.nickname })
                  : t('settings.unmuteA11y', { name: item.nickname })
              }
              onPress={() => void remove(item)}
            />
          </View>
        )}
      />
    );
  }

  return (
    <Screen
      scroll={false}
      header={
        <TopBar title={t('settings.blockedPlayers')} onBack={onBack} backLabel={t('a11y.back')} />
      }
    >
      {body}
    </Screen>
  );
}
