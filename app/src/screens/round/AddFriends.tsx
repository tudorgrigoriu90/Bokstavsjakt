import type { PlayerView } from '@bokstavsjakt/protocol';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { ListRow } from '@/components/ListRow';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

type Status = 'idle' | 'busy' | 'pending' | 'accepted';

export interface AddFriendsProps {
  meId: string;
  players: readonly PlayerView[];
  name: (userId: string) => string;
}

/**
 * "Bli vänner?" on the podium (BJ-454): the players of this game who are not friends yet, each
 * with "Lägg till". A request they already sent me becomes a friendship at once (server rule).
 * Hidden when the friends list cannot be read or there is no one to add.
 */
export function AddFriends({ meId, players, name }: AddFriendsProps) {
  const t = useT();
  const { spacing } = useTheme();
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});

  useEffect(() => {
    let live = true;
    callRpc('get_friends', {}).then(
      (r) => {
        if (live) setKnown(new Set([...r.friends, ...r.outgoing].map((p) => p.userId)));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  if (!known) return null;
  const others = players.filter((p) => p.userId !== meId && !known.has(p.userId));
  if (others.length === 0) return null;

  const add = async (userId: string) => {
    setStatus((s) => ({ ...s, [userId]: 'busy' }));
    try {
      const r = await callRpc('send_friend_request', { userId });
      setStatus((s) => ({ ...s, [userId]: r.status }));
    } catch (err) {
      setStatus((s) => ({ ...s, [userId]: 'idle' }));
      showToast(errorMessage(t, err instanceof ApiError ? err.code : 'unknown'), 'error');
    }
  };

  return (
    <View style={{ gap: spacing.xs, paddingTop: spacing.md }} testID="add-friends">
      <Text variant="h3" accessibilityRole="header">
        {t('gameOver.addFriends')}
      </Text>
      {others.map((p) => {
        const s = status[p.userId] ?? 'idle';
        const label = name(p.userId);
        return s === 'pending' || s === 'accepted' ? (
          <ListRow
            key={p.userId}
            label={label}
            value={s === 'pending' ? t('gameOver.requestSent') : t('gameOver.nowFriends')}
          />
        ) : (
          <ListRow
            key={p.userId}
            label={label}
            value={t('friends.add')}
            accessibilityLabel={t('friends.addA11y', { name: label })}
            disabled={s === 'busy'}
            onPress={() => void add(p.userId)}
          />
        );
      })}
    </View>
  );
}
