import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, View } from 'react-native';

import { Kubi } from '@/components/Kubi';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT } from '@/i18n';
import { playSound } from '@/lib/feedback';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Letters Kubi's faces flick through before landing (docs/design/07: 4–6). */
export const REVEAL_FLIPS = 5;
/** Kubi's size on the reveal screen (dp); its front face is 2/3 of it. */
const KUBI_SIZE = 200;
const UMLAUTS = ['Å', 'Ä', 'Ö'];

export interface LetterRevealProps {
  snapshot: RoomSnapshot;
  /** Injectable for tests (picks the decoy letters). */
  random?: () => number;
}

/**
 * The letters shown while Kubi spins: random letters of the room's pool other than the round
 * letter, never the same twice in a row, and at least one of Å Ä Ö when the pool has one.
 */
export function revealDecoys(
  pool: readonly string[],
  letter: string,
  random: () => number,
): string[] {
  const others = pool.filter((l) => l !== letter);
  if (others.length === 0) return [];
  const out: string[] = [];
  for (let k = 0; k < REVEAL_FLIPS; k++) {
    let i = Math.min(others.length - 1, Math.floor(random() * others.length));
    if (others[i] === out[k - 1]) i = (i + 1) % others.length;
    out.push(others[i] as string);
  }
  const umlaut = others.find((l) => UMLAUTS.includes(l));
  if (umlaut !== undefined && !out.some((l) => UMLAUTS.includes(l))) {
    out[Math.floor(REVEAL_FLIPS / 2)] = umlaut;
  }
  return out;
}

export interface RevealTimeline {
  /** Start (ms) of each step: 0 laugh, 1…n one decoy each, n+1 the letter turns in, n+2 landed. */
  starts: number[];
  /** When Kubi has landed on the letter (= the last start). */
  landedAt: number;
  /** The landing "pop" after `landedAt`. */
  popMs: number;
  /** How long Kubi's own face takes to turn away at the end of the laugh. */
  turnAwayMs: number;
}

/**
 * Timing of the show inside `total` (motion.reveal, 1.6 s ≤ 2 s): a laugh (20 %), then one
 * half-turn per decoy and one for the letter, each 30 % slower than the one before (the spin
 * slows down), then a short pop (12.5 %).
 */
export function revealTimeline(decoys: number, total: number = motion.reveal): RevealTimeline {
  const laughMs = Math.round(total * 0.2);
  const popMs = Math.round(total * 0.125);
  const spin = total - laughMs - popMs;
  const weights = Array.from({ length: decoys + 1 }, (_, i) => 1.3 ** i);
  const sum = weights.reduce((a, b) => a + b, 0);
  const starts = [0, laughMs];
  let at = laughMs;
  for (const w of weights.slice(0, -1)) {
    at += Math.floor((spin * w) / sum);
    starts.push(at);
  }
  at += Math.floor((spin * (weights[decoys] as number)) / sum);
  starts.push(at);
  return { starts, landedAt: at, popMs, turnAwayMs: Math.round(laughMs * 0.3) };
}

/**
 * Letter reveal (docs/design/07, BJ-173, BJ-339): Kubi the letter cube laughs, spins while its
 * faces flick through letters of the room's pool, slows down and lands on the round letter,
 * which pops; all within `motion.reveal`. A tap anywhere jumps to the landed frame; the server
 * clock is never delayed by the show (the round starts at the server's `startedAt`). Reduced
 * motion: no spin, Kubi winks and the letter fades in (300 ms). Screen readers hear
 * "Omgång 2 av 5. Bokstaven är Ö." once; the reveal sound plays on landing.
 */
export function LetterReveal({ snapshot, random = Math.random }: LetterRevealProps) {
  const t = useT();
  const { spacing } = useTheme();
  const reduced = useReducedMotion();
  const round = snapshot.round;
  const letter = round?.letter ?? '';
  const number = round?.number ?? snapshot.room.currentRound;
  const total = snapshot.room.totalRounds;
  const [decoys] = useState(() => revealDecoys(snapshot.room.settings.letters, letter, random));
  const [timeline] = useState(() => revealTimeline(decoys.length));
  const final = decoys.length + 2;
  const [step, setStep] = useState(0);
  const landed = reduced || step >= final;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const played = useRef(false);
  const [turn] = useState(() => new Animated.Value(0));
  const [laugh] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));
  const [fade] = useState(() => new Animated.Value(0));

  const stopTimers = () => {
    for (const id of timers.current) clearTimeout(id);
    timers.current = [];
  };

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t('a11y.reveal', { number, total, letter }));
    // Announce once per round letter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letter]);

  // The step clock: plain timers, so a skip or reduced motion can cut the show short.
  useEffect(() => {
    if (reduced) return;
    timers.current = timeline.starts.slice(1).map((at, i) => setTimeout(() => setStep(i + 1), at));
    return stopTimers;
  }, [reduced, timeline]);

  useEffect(() => {
    if (!landed || played.current) return;
    played.current = true;
    void playSound('letterReveal');
  }, [landed]);

  // What each step looks like.
  useEffect(() => {
    let anim: Animated.CompositeAnimation;
    if (reduced) {
      anim = Animated.timing(fade, {
        toValue: 1,
        duration: motion.reduced.reveal,
        useNativeDriver: true,
      });
    } else if (step === 0) {
      anim = Animated.sequence([
        Animated.timing(laugh, {
          toValue: 1,
          duration: (timeline.starts[1] as number) - timeline.turnAwayMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(turn, {
          toValue: 1,
          duration: timeline.turnAwayMs,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]);
    } else if (step < final) {
      const duration = (timeline.starts[step + 1] as number) - (timeline.starts[step] as number);
      turn.setValue(-1);
      anim = Animated.timing(turn, {
        toValue: step === final - 1 ? 0 : 1,
        duration,
        easing: step === final - 1 ? Easing.out(Easing.cubic) : Easing.linear,
        useNativeDriver: true,
      });
    } else {
      turn.setValue(0);
      laugh.setValue(1);
      anim = Animated.sequence([
        Animated.timing(pop, {
          toValue: 1.15,
          duration: Math.round(timeline.popMs * 0.4),
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pop, {
          toValue: 1,
          duration: Math.round(timeline.popMs * 0.6),
          easing: Easing.out(Easing.back(2)),
          useNativeDriver: true,
        }),
      ]);
    }
    anim.start();
    return () => anim.stop();
  }, [step, reduced, final, timeline, turn, laugh, pop, fade]);

  const skip = () => {
    stopTimers();
    setStep(final);
  };

  const categories = (round?.categories ?? snapshot.room.settings.categories)
    .map((c) => c.name)
    .join(' · ');

  // A half-turn: edge-on (±90°) when the face swaps, facing the player in the middle.
  const rotateY = turn.interpolate({
    inputRange: [-1, -0.4, 0.4, 1],
    outputRange: ['-90deg', '0deg', '0deg', '90deg'],
  });
  // The laugh: a giggly hop with a squash.
  const translateY = laugh.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -14, 0, -8, 0],
  });
  const giggle = laugh.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [1, 1.06, 0.96, 1.04, 1],
  });
  const shown = step <= decoys.length ? decoys[step - 1] : letter;

  return (
    <Screen header={<TopBar compact title={t('reveal.round', { number, total })} />} scroll={false}>
      <Pressable
        testID="reveal-skip"
        accessibilityRole="button"
        accessibilityLabel={t('reveal.skipA11y')}
        onPress={skip}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}
      >
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={t('a11y.letterTile', { letter })}
          testID="reveal-letter"
        >
          {reduced ? (
            <View>
              <Kubi pose="wink" size={KUBI_SIZE} />
              <Animated.View style={{ position: 'absolute', opacity: fade }}>
                <Kubi pose="letter" letter={letter} size={KUBI_SIZE} testID="reveal-cube" />
              </Animated.View>
            </View>
          ) : (
            <Animated.View
              style={{
                transform: [
                  { perspective: 800 },
                  { translateY },
                  { rotateY },
                  { scale: Animated.multiply(giggle, pop) },
                ],
              }}
            >
              {step === 0 ? (
                <Kubi pose="laugh" size={KUBI_SIZE} />
              ) : (
                <Kubi pose="letter" letter={shown} size={KUBI_SIZE} testID="reveal-cube" />
              )}
            </Animated.View>
          )}
        </View>
        <View style={{ gap: spacing.sm, opacity: landed ? 1 : 0 }}>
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
