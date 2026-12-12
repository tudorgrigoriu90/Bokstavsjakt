import type { RpcResponse } from '@bokstavsjakt/protocol';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { callRpc } from '@/api/rpc';
import { ListRow } from '@/components/ListRow';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useConnectivity } from '@/stores/connectivity';
import { useTheme } from '@/theme/useTheme';

import { useDisplayName } from './PersonRow';

type Invite = RpcResponse<'get_room_invites'>['invites'][number];

/**
 * Room invites from friends and new friend requests (BJ-454) on Home (BJ-223): checked when Home opens. Tapping one goes through the
 * invite flow, which joins with `join_room` (password included). Hidden when there are none,
 * offline, or when the check failed.
 */
export function FriendInvites() {
  const t = useT();
  const { spacing } = useTheme();
  const name = useDisplayName();
  const online = useConnectivity((s) => s.online);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    if (!online) return;
    let live = true;
    callRpc('get_room_invites', {}).then(
      (r) => {
        if (live) setInvites(r.invites);
      },
      () => undefined,
    );
    // New friend requests (BJ-454): a badge row into the friends list.
    callRpc('get_friends', {}).then(
      (r) => {
        if (live) setRequests(r.incoming.length);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [online]);

  if (invites.length === 0 && requests === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      {requests > 0 ? (
        <ListRow
          label={
            requests === 1
              ? t('friends.requestsOne')
              : t('friends.requestsMany', { count: requests })
          }
          onPress={() => router.push('/friends')}
          testID="friend-requests"
        />
      ) : null}
      {invites.length > 0 ? (
        <Text variant="h3" accessibilityRole="header">
          {t('friends.invites')}
        </Text>
      ) : null}
      {invites.map((i) => (
        <ListRow
          key={`${i.roomId}-${i.userId}`}
          label={t('friends.invite', { name: name(i), code: i.code })}
          value={t('friends.join')}
          accessibilityLabel={t('friends.joinA11y', { code: i.code, name: name(i) })}
          onPress={() => router.push({ pathname: '/r/[code]', params: { code: i.code } })}
        />
      ))}
    </View>
  );
}
