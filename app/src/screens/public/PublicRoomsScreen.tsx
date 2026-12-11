import type { RpcResponse } from '@bokstavsjakt/protocol';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { track } from '../../analytics';
import { toApiError } from '../../api/errors';
import { callRpc } from '../../api/rpc';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TopBar } from '../../components/TopBar';
import { errorMessage, useT } from '../../i18n';
import { ErrorState } from '../errors/ErrorState';
import { useRoom } from '../../stores/room';
import { useAgeConfirmed } from '../../stores/session';
import { useGameLanguage } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';
import { useFeatureFlag } from '../../version/appVersion';

function bannedUntil(detail: string | null): string | undefined {
  try {
    const parsed: unknown = JSON.parse(detail ?? '');
    const until = (parsed as { until?: unknown } | null)?.until;
    return typeof until === 'string' ? until : undefined;
  } catch {
    return undefined;
  }
}

type PublicRoom = RpcResponse<'list_public_rooms'>['rooms'][number];

export interface PublicRoomsScreenProps {
  onBack: () => void;
}

/**
 * Public rooms and Snabbspel (BJ-160, FR-029): open rooms with strangers in the game country,
 * fullest first, and a button that joins the fullest one or opens a new one. Only with the
 * `publicRooms` flag and a 13+ confirmation (FR-005); the chat in these rooms is phrases only.
 */
export function PublicRoomsScreen({ onBack }: PublicRoomsScreenProps) {
  const t = useT();
  const { colors, spacing, radius } = useTheme();
  const enabled = useFeatureFlag('publicRooms');
  const adult = useAgeConfirmed();
  const lang = useGameLanguage();
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // BJ-410: a ban gets the full-screen state with its end date (as in Create and Join).
  const [banned, setBanned] = useState<{ until?: string } | null>(null);
  const open = enabled && adult;

  const fetchRooms = useCallback(async (): Promise<{ rooms: PublicRoom[] } | { error: string }> => {
    try {
      return { rooms: (await callRpc('list_public_rooms', { lang })).rooms };
    } catch (err) {
      return { error: errorMessage(t, toApiError(err).code) };
    }
  }, [lang, t]);

  const apply = (result: { rooms: PublicRoom[] } | { error: string }) => {
    if ('rooms' in result) {
      setRooms(result.rooms);
      setError(null);
    } else {
      setError(result.error);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    void fetchRooms().then((result) => {
      if (live) apply(result);
    });
    return () => {
      live = false;
    };
  }, [open, fetchRooms]);

  const load = async () => {
    setError(null);
    apply(await fetchRooms());
  };

  async function enter(how: 'quick' | 'list', code?: string) {
    setBusy(true);
    setError(null);
    try {
      const snapshot =
        how === 'quick'
          ? await callRpc('quick_play', { lang })
          : await callRpc('join_room', { code: code ?? '' });
      useRoom.getState().receiveSnapshot(snapshot);
      track('room_joined', { source: how === 'quick' ? 'quick_play' : 'public_list' });
      router.replace(`/room/${snapshot.room.id}`);
    } catch (err) {
      const e = toApiError(err);
      if (e.code === 'banned') setBanned({ until: bannedUntil(e.detail) });
      else setError(errorMessage(t, e.code));
    } finally {
      setBusy(false);
    }
  }

  if (banned) return <ErrorState code="banned" params={banned} />;

  const blocked = !enabled ? t('error.feature_disabled') : !adult ? t('error.age_required') : null;

  return (
    <Screen
      header={<TopBar title={t('publicRooms.title')} onBack={onBack} backLabel={t('a11y.back')} />}
      footer={
        open ? (
          <Button
            label={t('publicRooms.quickPlay')}
            onPress={() => void enter('quick')}
            loading={busy}
            disabled={busy}
          />
        ) : undefined
      }
    >
      {blocked ? (
        <Text>{blocked}</Text>
      ) : (
        <View style={{ gap: spacing.md }}>
          <Text color="textMuted">{t('publicRooms.intro')}</Text>
          {error ? (
            <Text color="dangerText" accessibilityLiveRegion="assertive">
              {error}
            </Text>
          ) : null}
          {rooms === null && !error ? <ActivityIndicator /> : null}
          {rooms?.length === 0 ? <Text>{t('publicRooms.empty')}</Text> : null}
          {rooms?.map((room) => {
            const label = t(room.inGame ? 'publicRooms.rowInGameA11y' : 'publicRooms.rowA11y', {
              code: room.code,
              players: room.playerCount,
              max: room.maxPlayers,
              rounds: room.rounds,
              categories: room.categoryCount,
            });
            return (
              <Pressable
                key={room.code}
                accessibilityRole="button"
                accessibilityLabel={label}
                disabled={busy}
                onPress={() => void enter('list', room.code)}
                style={{
                  minHeight: 56,
                  padding: spacing.sm,
                  gap: spacing.xs,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.outline,
                  backgroundColor: colors.surface,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="bodyBold">{room.code}</Text>
                  <Text variant="bodyBold">
                    {t('publicRooms.players', { players: room.playerCount, max: room.maxPlayers })}
                  </Text>
                </View>
                <Text variant="caption" color="textMuted">
                  {t(room.inGame ? 'publicRooms.detailsInGame' : 'publicRooms.details', {
                    rounds: room.rounds,
                    categories: room.categoryCount,
                  })}
                </Text>
              </Pressable>
            );
          })}
          <Button
            variant="tertiary"
            label={t('publicRooms.refresh')}
            onPress={() => void load()}
            disabled={busy}
          />
        </View>
      )}
    </Screen>
  );
}
