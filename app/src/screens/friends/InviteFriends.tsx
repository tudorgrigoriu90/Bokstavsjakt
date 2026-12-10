import type { RpcResponse } from '@bokstavsjakt/protocol';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { errorMessage, useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { PersonRow, useDisplayName } from './PersonRow';

type Friend = RpcResponse<'get_friends'>['friends'][number];

/**
 * "Bjud in vänner" in the lobby (BJ-223 AC2): my friends, each with an invite button. The friend
 * sees the invite on Home and under Vänner; the server checks friendship, seat and blocks.
 */
export function InviteFriends({ roomId }: { roomId: string }) {
  const t = useT();
  const { spacing } = useTheme();
  const name = useDisplayName();
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [invited, setInvited] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fail = (err: unknown) => setError(errorMessage(t, toApiError(err).code));

  const toggle = () => {
    setOpen((v) => !v);
    setError(null);
    if (friends === null) {
      callRpc('get_friends', {}).then((r) => setFriends(r.friends), fail);
    }
  };
  const invite = (friend: Friend) => {
    setError(null);
    callRpc('invite_friend', { roomId, userId: friend.userId }).then(
      () => setInvited((list) => [...list, friend.userId]),
      fail,
    );
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <Button
        variant="tertiary"
        label={open ? t('friends.inviteClose') : t('friends.inviteOpen')}
        onPress={toggle}
      />
      {error ? (
        <Text color="dangerText" accessibilityLiveRegion="assertive">
          {error}
        </Text>
      ) : null}
      {open && friends === null && !error ? (
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      ) : null}
      {open && friends?.length === 0 ? (
        <Text color="textMuted">{t('friends.inviteNone')}</Text>
      ) : null}
      {open
        ? friends?.map((f) => (
            <PersonRow key={f.userId} person={f} text={name(f)} testID={`invite-${f.userId}`}>
              {invited.includes(f.userId) ? (
                <Text color="textMuted">{t('friends.invited')}</Text>
              ) : (
                <Button
                  variant="secondary"
                  label={t('friends.inviteOne')}
                  accessibilityLabel={t('friends.inviteOneA11y', { name: name(f) })}
                  onPress={() => invite(f)}
                />
              )}
            </PersonRow>
          ))
        : null}
    </View>
  );
}
