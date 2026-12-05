import { REACTION_EMOJI, type ReactionEmoji } from '@bokstavsjakt/content';
import { Pressable, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import type { TKey } from '@/i18n';
import { useRoom } from '@/stores/room';
import { useTheme } from '@/theme/useTheme';

/** Screen-reader names of the fixed emoji set (docs/design/11). */
const LABELS: Record<ReactionEmoji, TKey> = {
  '👏': 'reactions.clap',
  '😂': 'reactions.laugh',
  '😮': 'reactions.wow',
  '🔥': 'reactions.fire',
  '❤️': 'reactions.heart',
  '🙈': 'reactions.monkey',
  '🤔': 'reactions.thinking',
  '🎉': 'reactions.party',
};

/** Recent reactions shown above the buttons. */
const SHOWN = 6;

/**
 * Emoji reactions on the results screen (FR-081, BJ-222): 48 dp buttons sending
 * `send_reaction`, and the latest reactions of the room ("👏 Sam").
 */
export function ReactionBar({ roomId }: { roomId: string }) {
  const t = useT();
  const { spacing, size, radius, colors } = useTheme();
  const reactions = useRoom((s) => s.data?.reactions);
  const players = useRoom((s) => s.data?.snapshot.players);
  const recent = (reactions ?? []).slice(-SHOWN);
  const name = (userId: string) =>
    players?.find((p) => p.userId === userId)?.nickname ?? t('review.formerPlayer');

  const react = async (emoji: ReactionEmoji) => {
    try {
      await callRpc('send_reaction', { roomId, emoji });
    } catch (err) {
      showToast(errorMessage(t, err instanceof ApiError ? err.code : 'unknown'), 'error');
    }
  };

  return (
    <View style={{ gap: spacing.xs }} testID="reactions">
      {recent.length > 0 ? (
        <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
          {recent
            .map((r) => t('reactions.from', { emoji: r.emoji, name: name(r.userId) }))
            .join('  ')}
        </Text>
      ) : null}
      <View
        accessibilityRole="toolbar"
        accessibilityLabel={t('reactions.label')}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}
      >
        {REACTION_EMOJI.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityLabel={t(LABELS[emoji])}
            onPress={() => void react(emoji)}
            style={{
              minWidth: size.tap,
              minHeight: size.tap,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.outline,
            }}
          >
            <Text variant="h3" importantForAccessibility="no">
              {emoji}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
