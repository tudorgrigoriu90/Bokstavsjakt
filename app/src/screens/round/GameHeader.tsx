import { useContext, useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { Banner } from '@/components/Banner';
import { LetterTile } from '@/components/LetterTile';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT } from '@/i18n';
import { remainingMs } from '@/realtime/clock';
import { useTheme } from '@/theme/useTheme';

import { GameMenuContext } from './GameMenu';
import { formatClock, LOW_SECONDS, TimerBar } from './TimerBar';
import { useNow } from './useNow';

export interface GameHeaderProps {
  title: string;
  letter: string;
  /** Server deadline of the countdown; none → no timer. */
  deadlineAt?: string | null;
  /** Length of the whole phase in ms (for the bar's fraction). */
  totalMs?: number;
  clockOffsetMs: number;
  /** Shows the "Ansluter…" banner under the bar. */
  reconnecting?: boolean;
  /** Called once when the last 10 s start (gentle haptic, docs/design/08). */
  onLow?: () => void;
}

/** Thresholds announced once each to screen readers (the timer is not a live region). */
const ANNOUNCE_AT = [30, 10] as const;

/**
 * In-game header (docs/design/08/10): compact TopBar with the time left as text, then the letter
 * tile and the timer bar. It owns the clock tick, so the screen body never re-renders per tick.
 */
export function GameHeader({
  title,
  letter,
  deadlineAt = null,
  totalMs = 0,
  clockOffsetMs,
  reconnecting = false,
  onLow,
}: GameHeaderProps) {
  const t = useT();
  const { spacing, size } = useTheme();
  const openMenu = useContext(GameMenuContext);
  const now = useNow();
  const left = remainingMs(deadlineAt, clockOffsetMs, now);
  const low = left !== null && left <= LOW_SECONDS * 1000;
  // The announcement step reached so far: 0 none, 1 = 30 s, 2 = 10 s (only while time runs).
  const step = left === null || left === 0 ? 0 : ANNOUNCE_AT.filter((s) => left <= s * 1000).length;
  const onLowRef = useRef(onLow);
  useEffect(() => {
    onLowRef.current = onLow;
  });
  const lastStep = useRef<number | null>(null);
  useEffect(() => {
    const prev = lastStep.current;
    lastStep.current = step;
    // Only thresholds crossed while watching (not the state we arrived in).
    if (prev === null || step <= prev) return;
    const seconds = ANNOUNCE_AT[step - 1] as number;
    AccessibilityInfo.announceForAccessibility(t('a11y.timeLeft', { seconds }));
    if (seconds === LOW_SECONDS) onLowRef.current?.();
    // Announce each threshold once, when it is reached.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  return (
    <View>
      <TopBar
        compact
        title={title}
        right={
          <>
            {left === null ? null : (
              <Text
                variant="h2"
                color="onSecondary"
                testID="time-left"
                accessibilityLabel={t('a11y.timeLeft', { seconds: Math.ceil(left / 1000) })}
                style={{ paddingHorizontal: spacing.sm, fontWeight: low ? '800' : undefined }}
              >
                {formatClock(left)}
              </Text>
            )}
            {openMenu ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('game.menu')}
                onPress={openMenu}
                style={{
                  minWidth: size.tap,
                  minHeight: size.tap,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="h2" color="onSecondary" importantForAccessibility="no">
                  {'⋮' /* i18n-ignore: menu glyph */}
                </Text>
              </Pressable>
            ) : null}
          </>
        }
      />
      {reconnecting ? <Banner text={t('state.reconnecting')} testID="reconnecting" /> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
        }}
      >
        <LetterTile
          letter={letter}
          size="sm"
          accessibilityLabel={t('a11y.letterTile', { letter })}
        />
        {left === null ? null : <TimerBar fraction={totalMs > 0 ? left / totalMs : 0} low={low} />}
      </View>
    </View>
  );
}
