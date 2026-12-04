import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native';

import { LetterTile } from '@/components/LetterTile';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT } from '@/i18n';
import { playSound } from '@/lib/feedback';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Letters the tile flips through before landing (docs/design/07: 4–6). */
export const REVEAL_FLIPS = 5;

export interface LetterRevealProps {
  snapshot: RoomSnapshot;
  /** Injectable for tests (picks the decoy letters). */
  random?: () => number;
}

function decoys(pool: readonly string[], letter: string, random: () => number): string[] {
  const others = pool.filter((l) => l !== letter);
  if (others.length === 0) return [];
  return Array.from({ length: REVEAL_FLIPS }, () => {
    const i = Math.min(others.length - 1, Math.floor(random() * others.length));
    return others[i] as string;
  });
}

/**
 * Letter reveal (docs/design/07, BJ-173): the tile flips through a few letters of the room's pool
 * and lands on the drawn letter within `motion.reveal` (1.6 s ≤ 2 s). A tap anywhere jumps to the
 * final frame; the server clock is never delayed by the animation. Reduced motion: no flip, a
 * 300 ms fade. Screen readers hear "Omgång 2 av 5. Bokstaven är Ö." once.
 */
export function LetterReveal({ snapshot, random = Math.random }: LetterRevealProps) {
  const t = useT();
  const { spacing } = useTheme();
  const reduced = useReducedMotion();
  const round = snapshot.round;
  const letter = round?.letter ?? '';
  const number = round?.number ?? snapshot.room.currentRound;
  const total = snapshot.room.totalRounds;
  const [frames] = useState(() => decoys(snapshot.room.settings.letters, letter, random));
  const [frame, setFrame] = useState(0);
  const done = reduced || frame >= frames.length;
  const shown = done ? letter : (frames[frame] ?? letter);
  const [opacity] = useState(() => new Animated.Value(reduced ? 0 : 1));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t('a11y.reveal', { number, total, letter }));
    void playSound('letterReveal');
    // Announce once per round letter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letter]);

  useEffect(() => {
    if (done) return;
    const step = Math.floor(motion.reveal / (frames.length + 1));
    const id = setInterval(() => setFrame((f) => f + 1), step);
    return () => clearInterval(id);
  }, [done, frames.length]);

  useEffect(() => {
    if (!reduced) return;
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: motion.reduced.reveal,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, opacity]);

  const categories = (round?.categories ?? snapshot.room.settings.categories)
    .map((c) => c.name)
    .join(' · ');

  return (
    <Screen header={<TopBar compact title={t('reveal.round', { number, total })} />} scroll={false}>
      <Pressable
        testID="reveal-skip"
        accessibilityRole="button"
        accessibilityLabel={t('reveal.skipA11y')}
        onPress={() => setFrame(frames.length)}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}
      >
        <Animated.View style={{ opacity }} testID="reveal-tile">
          <LetterTile
            letter={shown}
            size="xl"
            accessibilityLabel={t('a11y.letterTile', { letter })}
            testID="reveal-letter"
          />
        </Animated.View>
        <View style={{ gap: spacing.sm, opacity: done ? 1 : 0 }}>
          <Text variant="h1" center>
            {t('reveal.letterIs', { letter })}
          </Text>
          <Text variant="caption" color="textMuted" center>
            {categories}
          </Text>
        </View>
        <Text variant="caption" color="textMuted" center importantForAccessibility="no">
          {t('reveal.tapToSkip')}
        </Text>
      </Pressable>
    </Screen>
  );
}
