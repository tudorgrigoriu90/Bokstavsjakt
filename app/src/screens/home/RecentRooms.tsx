import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { callRpc } from '@/api/rpc';
import { ListRow } from '@/components/ListRow';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useConnectivity } from '@/stores/connectivity';
import { RECENT_CHECK_MS, useRecentRooms } from '@/stores/recentRooms';
import { useTheme } from '@/theme/useTheme';

/**
 * "Senaste rum" (FR-012, docs/design/02): my last rooms that are still open, checked with
 * `room_status` (at most every 5 minutes). Hidden when there are none or the check failed.
 * Tapping a row goes through the invite flow, which joins with `join_room` (password included).
 */
export function RecentRooms({ now = Date.now }: { now?: () => number }) {
  const t = useT();
  const { spacing } = useTheme();
  const online = useConnectivity((s) => s.online);
  const rooms = useRecentRooms((s) => s.rooms);
  const open = useRecentRooms((s) => s.open);
  const codes = rooms.map((r) => r.code).join(',');

  useEffect(() => {
    if (!online || codes === '') return;
    const { checkedAt } = useRecentRooms.getState();
    const at = now();
    if (checkedAt !== null && at - checkedAt < RECENT_CHECK_MS) return;
    const list = codes.split(',');
    callRpc('room_status', { codes: list }).then(
      ({ rooms: status }) => {
        const isOpen = status.filter((r) => r.open).map((r) => r.code);
        const closed = list.filter((c) => !isOpen.includes(c));
        useRecentRooms.getState().applyStatus(isOpen, closed, at);
      },
      () => undefined, // rate limited or offline: the section stays as it was
    );
  }, [online, codes, now]);

  const shown = rooms.filter((r) => open?.includes(r.code));
  if (shown.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="h3" accessibilityRole="header">
        {t('home.recent.title')}
      </Text>
      {shown.map((r) => (
        <ListRow
          key={r.code}
          label={r.hostName ? `${r.code} · ${r.hostName}` : r.code}
          value={t('home.recent.rejoin')}
          accessibilityLabel={t('home.recent.rowA11y', { code: r.code, host: r.hostName })}
          onPress={() => router.push({ pathname: '/r/[code]', params: { code: r.code } })}
        />
      ))}
    </View>
  );
}
