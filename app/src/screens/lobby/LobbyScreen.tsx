import { FREE_MAX_PLAYERS, MIN_PLAYERS, TIME_PRESETS } from '@bokstavsjakt/game-core';
import type { PlayerView, RoomSnapshot } from '@bokstavsjakt/protocol';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { listBlocks, setBlock, type BlockKind } from '../../api/blocks';
import { toApiError } from '../../api/errors';
import { callRpc } from '../../api/rpc';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Kubi } from '../../components/Kubi';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Text } from '../../components/Text';
import { showToast } from '../../components/Toast';
import { ToggleRow } from '../../components/ToggleRow';
import { TopBar } from '../../components/TopBar';
import { errorMessage, useT } from '../../i18n';
import { LimitNote } from '../../pro/LimitNote';
import type { RoomData } from '../../realtime/roomReducer';
import { useRoom } from '../../stores/room';
import { useTheme } from '../../theme/useTheme';
import { ChatPanel } from '../chat/ChatPanel';
import { RoomCountry } from '../country/RoomCountry';
import { InviteFriends } from '../friends/InviteFriends';
import { ReportSheet, type ReportTarget } from '../moderation/ReportSheet';
import { InviteCard } from './InviteCard';
import { COMPACT_ROW_HEIGHT, PlayerRow, ROW_HEIGHT } from './PlayerRow';

export interface LobbyScreenProps {
  data: RoomData;
  reconnecting?: boolean;
}

type Confirm =
  | { kind: 'leave' }
  | { kind: 'close' }
  | { kind: 'kick'; player: PlayerView }
  | { kind: 'host'; player: PlayerView }
  | { kind: 'block'; player: PlayerView };

/** Rooms this big switch to compact rows (docs/design/06 "Big room"). */
const COMPACT_FROM = 20;

/**
 * The lobby, "Rummet" (docs/design/06, FR-023/024/028): invite card with code, QR and share, the
 * settings summary, the virtualised player list, Starta for the host (≥ 2 players) and the host
 * controls (settings, kick with optional 10-minute ban, transfer host, close room), plus the
 * mute / block / report entry point on every other player's row.
 */
export function LobbyScreen({ data, reconnecting = false }: LobbyScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const { snapshot } = data;
  const { room, players, me } = snapshot;
  const isHost = room.hostId === me.userId;
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<PlayerView | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [ban, setBan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [blocks, setBlocks] = useState<ReadonlyMap<string, BlockKind>>(new Map());
  const prevHost = useRef(room.hostId);

  useEffect(() => {
    let alive = true;
    listBlocks().then(
      (rows) => alive && setBlocks(new Map(rows.map((b) => [b.userId, b.kind]))),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);

  // Host migrated or transferred: tell everyone, buttons switch at once (docs/design/06).
  useEffect(() => {
    if (prevHost.current !== room.hostId) {
      const host = players.find((p) => p.userId === room.hostId);
      if (host) showToast(t('lobby.hostChanged', { name: host.nickname }), 'info');
      prevHost.current = room.hostId;
    }
  }, [room.hostId, players, t]);

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    try {
      return await action();
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  const receive = (s: RoomSnapshot) => useRoom.getState().receiveSnapshot(s);
  const exitRoom = () => {
    useRoom.getState().leave();
    router.replace('/');
  };

  const start = () =>
    void run(async () =>
      receive(await callRpc('start_game', { roomId: room.id, expectedVersion: room.stateVersion })),
    );

  const confirmAction = async () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    switch (c.kind) {
      case 'leave':
        if ((await run(() => callRpc('leave_room', { roomId: room.id }))) !== undefined) exitRoom();
        return;
      case 'close':
        if ((await run(() => callRpc('close_room', { roomId: room.id }))) !== undefined) exitRoom();
        return;
      case 'kick': {
        const s = await run(() =>
          callRpc('kick_player', { roomId: room.id, userId: c.player.userId, ban }),
        );
        if (s) {
          receive(s);
          showToast(t('lobby.player.kicked', { name: c.player.nickname }), 'success');
        }
        return;
      }
      case 'host': {
        const s = await run(() =>
          callRpc('transfer_host', { roomId: room.id, userId: c.player.userId }),
        );
        if (s) receive(s);
        return;
      }
      case 'block':
        await setKind(c.player, 'block');
        return;
    }
  };

  async function setKind(player: PlayerView, kind: BlockKind | null) {
    const ok = await run(async () => {
      await setBlock(player.userId, kind);
      return true;
    });
    if (!ok) return;
    setBlocks((m) => {
      const next = new Map(m);
      if (kind) next.set(player.userId, kind);
      else next.delete(player.userId);
      return next;
    });
    const was = blocks.get(player.userId);
    const key =
      kind === 'mute'
        ? 'moderation.muteDone'
        : kind === 'block'
          ? 'moderation.blockDone'
          : was === 'block'
            ? 'moderation.unblockDone'
            : 'moderation.unmuteDone';
    showToast(t(key, { name: player.nickname }), 'success');
  }

  const onRowPress = useCallback((p: PlayerView) => setSelected(p), []);
  const compact = players.length >= COMPACT_FROM;
  const rowHeight = compact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT;
  const alone = players.length < MIN_PLAYERS;
  const host = players.find((p) => p.userId === room.hostId);
  const chatLabel = t(`createRoom.chat.${room.settings.chatMode}`);
  const summary = t('lobby.summary', {
    rounds: room.settings.rounds,
    categories: room.settings.categories.length,
    seconds: TIME_PRESETS[room.settings.timePreset],
    chat: chatLabel,
  });
  const full = players.length >= room.settings.maxPlayers;
  const openSettings = () => router.push(`/room/${room.id}/settings`);

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <InviteCard code={room.code} alone={alone} />
      <InviteFriends roomId={room.id} />
      {isHost ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('lobby.summaryEditA11y', { summary })}
          onPress={openSettings}
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <Text color="link">{`${summary} ›` /* i18n-ignore: chevron glyph */}</Text>
        </Pressable>
      ) : (
        <Text color="textMuted">{summary}</Text>
      )}
      <RoomCountry language={room.settings.language} />
      {room.isPublic === true ? <Text color="textMuted">{t('lobby.public')}</Text> : null}
      <Text variant="h3" accessibilityRole="header">
        {t('lobby.players', { count: players.length, max: room.settings.maxPlayers })}
      </Text>
      {isHost && full && !room.hostIsPro && room.settings.maxPlayers === FREE_MAX_PLAYERS ? (
        <LimitNote limit="players" where={{ room: 'LOBBY' }} max={FREE_MAX_PLAYERS} />
      ) : null}
      {alone ? (
        <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm }}>
          <Kubi pose="wink" size={72} />
          <Text variant="bodyBold">{t('lobby.alone')}</Text>
          {/* BJ-480: a new player alone in a room had nothing to do; practice keeps the room. */}
          <Text color="textMuted" center>
            {t('lobby.aloneSolo')}
          </Text>
          <Button
            variant="secondary"
            label={t('lobby.practice')}
            onPress={() => router.push('/solo')}
          />
        </View>
      ) : null}
    </View>
  );

  const selectedKind = selected ? blocks.get(selected.userId) : undefined;
  const confirmTitle = (c: Confirm): string => {
    switch (c.kind) {
      case 'leave':
        return t('lobby.confirmLeave');
      case 'close':
        return t('lobby.confirmClose');
      case 'kick':
        return t('lobby.player.kickConfirm', { name: c.player.nickname });
      case 'host':
        return t('lobby.player.makeHostConfirm', { name: c.player.nickname });
      case 'block':
        return t('moderation.blockConfirm', { name: c.player.nickname });
    }
  };
  const confirmLabel = (c: Confirm): string =>
    c.kind === 'leave'
      ? t('lobby.menu.leave')
      : c.kind === 'close'
        ? t('lobby.menu.close')
        : c.kind === 'kick'
          ? t('lobby.player.kick')
          : c.kind === 'host'
            ? t('lobby.player.makeHost')
            : t('moderation.block');

  return (
    <>
      <Screen
        scroll={false}
        header={
          <TopBar
            title={t('lobby.title')}
            onBack={() => setConfirm({ kind: 'leave' })}
            backLabel={t('lobby.menu.leave')}
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('a11y.menu')}
                onPress={() => setMenuOpen(true)}
                hitSlop={12}
                style={{
                  minWidth: 48,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="h2" importantForAccessibility="no">
                  {'⋮' /* i18n-ignore: menu glyph */}
                </Text>
              </Pressable>
            }
          />
        }
        footer={
          isHost ? (
            <View style={{ gap: spacing.xs }}>
              {alone ? (
                <Text color="textMuted" center>
                  {t('lobby.needTwo')}
                </Text>
              ) : null}
              <Button
                label={t('lobby.start')}
                onPress={start}
                disabled={alone || busy}
                loading={busy}
                accessibilityHint={alone ? t('lobby.needTwo') : undefined}
              />
            </View>
          ) : (
            <Text variant="caption" color="textMuted" center accessibilityLiveRegion="polite">
              {t('lobby.waitingForHost', { name: host?.nickname ?? '' })}
            </Text>
          )
        }
      >
        {reconnecting ? <Banner text={t('state.reconnecting')} /> : null}
        <FlatList
          testID="player-list"
          style={{ flex: 1 }}
          data={players}
          keyExtractor={(p) => p.userId}
          ListHeaderComponent={header}
          renderItem={({ item }) => (
            <PlayerRow
              player={item}
              isMe={item.userId === me.userId}
              compact={compact}
              onPress={item.userId === me.userId ? undefined : onRowPress}
            />
          )}
          getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
          initialNumToRender={12}
          windowSize={7}
          removeClippedSubviews
        />
        <ChatPanel snapshot={data.snapshot} />
      </Screen>

      <Sheet
        visible={menuOpen}
        title={t('lobby.title')}
        onDismiss={() => setMenuOpen(false)}
        dismissLabel={t('common.close')}
        testID="lobby-menu"
      >
        {isHost ? (
          <Button
            variant="tertiary"
            label={t('lobby.menu.settings')}
            onPress={() => {
              setMenuOpen(false);
              openSettings();
            }}
          />
        ) : null}
        {isHost ? (
          <Button
            variant="danger"
            label={t('lobby.menu.close')}
            onPress={() => {
              setMenuOpen(false);
              setConfirm({ kind: 'close' });
            }}
          />
        ) : null}
        <Button
          variant="tertiary"
          label={t('lobby.menu.leave')}
          onPress={() => {
            setMenuOpen(false);
            setConfirm({ kind: 'leave' });
          }}
        />
      </Sheet>

      <Sheet
        visible={selected !== null}
        title={selected?.nickname ?? ''}
        onDismiss={() => setSelected(null)}
        dismissLabel={t('common.close')}
        testID="player-sheet"
      >
        {selected && isHost ? (
          <>
            <Button
              variant="tertiary"
              label={t('lobby.player.makeHost')}
              onPress={() => {
                setSelected(null);
                setConfirm({ kind: 'host', player: selected });
              }}
            />
            <Button
              variant="tertiary"
              label={t('lobby.player.kick')}
              onPress={() => {
                setSelected(null);
                setBan(false);
                setConfirm({ kind: 'kick', player: selected });
              }}
            />
          </>
        ) : null}
        {selected ? (
          <>
            <Button
              variant="tertiary"
              label={selectedKind === 'mute' ? t('moderation.unmute') : t('moderation.mute')}
              onPress={() => {
                setSelected(null);
                void setKind(selected, selectedKind === 'mute' ? null : 'mute');
              }}
            />
            <Button
              variant="tertiary"
              label={selectedKind === 'block' ? t('moderation.unblock') : t('moderation.block')}
              onPress={() => {
                setSelected(null);
                if (selectedKind === 'block') void setKind(selected, null);
                else setConfirm({ kind: 'block', player: selected });
              }}
            />
            <Button
              variant="tertiary"
              label={t('moderation.report')}
              onPress={() => {
                setSelected(null);
                setReport({ userId: selected.userId, nickname: selected.nickname });
              }}
            />
          </>
        ) : null}
      </Sheet>

      <Dialog
        visible={confirm !== null}
        title={confirm ? confirmTitle(confirm) : ''}
        onDismiss={() => setConfirm(null)}
        dismissLabel={t('common.close')}
        actions={
          <>
            <Button
              variant="tertiary"
              label={t('common.cancel')}
              onPress={() => setConfirm(null)}
            />
            <Button
              variant={confirm?.kind === 'host' || confirm?.kind === 'leave' ? 'primary' : 'danger'}
              label={confirm ? confirmLabel(confirm) : ''}
              onPress={() => void confirmAction()}
            />
          </>
        }
      >
        {confirm?.kind === 'kick' ? (
          <ToggleRow label={t('lobby.player.kickBan')} value={ban} onChange={setBan} />
        ) : null}
      </Dialog>

      <ReportSheet
        target={report}
        roomId={room.id}
        snapshot={report ? `nickname: ${report.nickname}` : undefined}
        onClose={() => setReport(null)}
      />
    </>
  );
}
