import { getAvatar } from '@bokstavsjakt/content';
import type { PlayerView } from '@bokstavsjakt/protocol';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '../../components/Avatar';
import { Badge } from '../../components/Badge';
import { Text } from '../../components/Text';
import { useT } from '../../i18n';
import { useTheme } from '../../theme/useTheme';

export const ROW_HEIGHT = 56;
export const COMPACT_ROW_HEIGHT = 48;

export interface PlayerRowProps {
  player: PlayerView;
  isMe: boolean;
  /** Rooms with ≥ 20 players use 48 dp rows with 32 dp avatars (docs/design/06). */
  compact: boolean;
  /** Opens the player's action sheet; omitted for your own row. */
  onPress?: (player: PlayerView) => void;
}

/**
 * One lobby row: avatar, nickname, host crown, Pro badge (only when the player shows it) and the
 * connection status in words (NFR-ACC-2). Memoised: 50-player rooms re-render only changed rows.
 */
export const PlayerRow = memo(function PlayerRow({
  player,
  isMe,
  compact,
  onPress,
}: PlayerRowProps) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const label = t('lobby.rowA11y', {
    name: player.nickname,
    you: isMe ? t('lobby.rowYouA11y') : '',
    host: player.isHost ? t('lobby.rowHostA11y') : '',
    pro: player.showProBadge ? t('lobby.rowProA11y') : '',
    status: player.isConnected ? t('lobby.connected') : t('lobby.disconnected').toLowerCase(),
  });
  return (
    <Pressable
      testID={`player-${player.userId}`}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      accessibilityHint={onPress ? t('a11y.menu') : undefined}
      disabled={!onPress}
      onPress={() => onPress?.(player)}
      style={{
        height: compact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
      }}
    >
      <View style={{ opacity: player.isConnected ? 1 : 0.5 }}>
        <Avatar
          svg={getAvatar(player.avatar)?.svg}
          name={player.nickname}
          accessibilityLabel=""
          size={compact ? 32 : 40}
        />
      </View>
      <Text numberOfLines={1} style={{ flexShrink: 1 }} variant={isMe ? 'bodyBold' : 'body'}>
        {isMe ? `${player.nickname} ${t('lobby.you')}` : player.nickname}
      </Text>
      {player.isHost ? <Badge variant="host" label={t('lobby.host')} /> : null}
      {player.showProBadge ? <Badge variant="pro" label={t('lobby.pro')} /> : null}
      <View style={{ flex: 1 }} />
      {player.isConnected ? null : (
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {t('lobby.disconnected')}
        </Text>
      )}
      {onPress ? (
        <Text variant="h3" color="textMuted" importantForAccessibility="no" numberOfLines={1}>
          {'⋮' /* i18n-ignore: menu glyph */}
        </Text>
      ) : null}
    </Pressable>
  );
});
