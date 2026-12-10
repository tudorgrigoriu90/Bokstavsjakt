import type { RpcResponse } from '@bokstavsjakt/protocol';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { PersonRow, useDisplayName } from './PersonRow';

type Friends = RpcResponse<'get_friends'>;
type Invite = RpcResponse<'get_room_invites'>['invites'][number];

export interface FriendsScreenProps {
  onBack: () => void;
  /** Opens the join flow for a room code (an invite from a friend). */
  onJoin: (code: string) => void;
}

/**
 * Friends (BJ-223, FR-084): room invites from friends, friend requests, the friends list, my sent
 * requests and the people I played with in the last 30 days. The server enforces who may be asked
 * (recent co-players, no blocks) and the limit of 100.
 */
export function FriendsScreen({ onBack, onJoin }: FriendsScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const name = useDisplayName();
  const [data, setData] = useState<Friends | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback((err: unknown) => setError(errorMessage(t, toApiError(err).code)), [t]);
  // Bumped after every change, so the lists are read again from the server.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([callRpc('get_friends', {}), callRpc('get_room_invites', {})]).then(
      ([friends, rooms]) => {
        if (!live) return;
        setData(friends);
        setInvites(rooms.invites);
      },
      (err: unknown) => {
        if (live) fail(err);
      },
    );
    return () => {
      live = false;
    };
  }, [version, fail]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVersion((v) => v + 1);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const section = (title: string) => (
    <Text variant="h3" accessibilityRole="header">
      {title}
    </Text>
  );
  const empty =
    data !== null &&
    invites.length === 0 &&
    data.friends.length + data.incoming.length + data.outgoing.length + data.suggestions.length ===
      0;

  return (
    <Screen
      header={<TopBar title={t('friends.title')} onBack={onBack} backLabel={t('a11y.back')} />}
    >
      <View style={{ gap: spacing.md }}>
        {error ? (
          <Text color="dangerText" accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        {data === null && !error ? (
          <ActivityIndicator accessibilityLabel={t('common.loading')} />
        ) : null}
        {empty ? <Text>{t('friends.empty')}</Text> : null}

        {invites.length > 0 ? section(t('friends.invites')) : null}
        {invites.map((i) => (
          <PersonRow
            key={`${i.roomId}-${i.userId}`}
            person={i}
            text={t('friends.invite', { name: name(i), code: i.code })}
          >
            <Button
              label={t('friends.join')}
              accessibilityLabel={t('friends.joinA11y', { code: i.code, name: name(i) })}
              onPress={() => onJoin(i.code)}
            />
            <Button
              variant="tertiary"
              label={t('friends.dismiss')}
              accessibilityLabel={t('friends.dismissA11y', { name: name(i) })}
              disabled={busy}
              onPress={() =>
                void run(() =>
                  callRpc('dismiss_room_invite', { roomId: i.roomId, userId: i.userId }),
                )
              }
            />
          </PersonRow>
        ))}

        {data && data.incoming.length > 0 ? section(t('friends.incoming')) : null}
        {data?.incoming.map((p) => (
          <PersonRow key={p.userId} person={p} text={name(p)}>
            <Button
              variant="secondary"
              label={t('friends.accept')}
              accessibilityLabel={t('friends.acceptA11y', { name: name(p) })}
              disabled={busy}
              onPress={() =>
                void run(() =>
                  callRpc('respond_friend_request', { userId: p.userId, accept: true }),
                )
              }
            />
            <Button
              variant="tertiary"
              label={t('friends.decline')}
              accessibilityLabel={t('friends.declineA11y', { name: name(p) })}
              disabled={busy}
              onPress={() =>
                void run(() =>
                  callRpc('respond_friend_request', { userId: p.userId, accept: false }),
                )
              }
            />
          </PersonRow>
        ))}

        {data && data.friends.length > 0 ? section(t('friends.list')) : null}
        {data?.friends.map((p) => (
          <PersonRow key={p.userId} person={p} text={name(p)}>
            <Button
              variant="tertiary"
              label={t('friends.remove')}
              accessibilityLabel={t('friends.removeA11y', { name: name(p) })}
              disabled={busy}
              onPress={() => void run(() => callRpc('remove_friend', { userId: p.userId }))}
            />
          </PersonRow>
        ))}

        {data && data.outgoing.length > 0 ? section(t('friends.outgoing')) : null}
        {data?.outgoing.map((p) => (
          <PersonRow key={p.userId} person={p} text={name(p)}>
            <Button
              variant="tertiary"
              label={t('friends.cancel')}
              accessibilityLabel={t('friends.cancelA11y', { name: name(p) })}
              disabled={busy}
              onPress={() => void run(() => callRpc('remove_friend', { userId: p.userId }))}
            />
          </PersonRow>
        ))}

        {data && data.suggestions.length > 0 ? section(t('friends.suggestions')) : null}
        {data?.suggestions.map((p) => (
          <PersonRow key={p.userId} person={p} text={name(p)}>
            <Button
              variant="secondary"
              label={t('friends.add')}
              accessibilityLabel={t('friends.addA11y', { name: name(p) })}
              disabled={busy}
              onPress={() => void run(() => callRpc('send_friend_request', { userId: p.userId }))}
            />
          </PersonRow>
        ))}
      </View>
    </Screen>
  );
}
