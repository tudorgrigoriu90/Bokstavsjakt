import { View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Seconds from which the countdown is shown in `timerLow` (docs/design/08 "Last 10 s"). */
export const LOW_SECONDS = 10;

export interface TimerBarProps {
  /** 0..1 of the phase left. */
  fraction: number;
  low: boolean;
  testID?: string;
}

/**
 * 12 dp countdown bar (ProgressBar/Timer): wheat fill, `timerLow` in the last 10 s, never
 * Dalaröd on the track. Decorative; the time is also given as text.
 */
export function TimerBar({ fraction, low, testID = 'timer' }: TimerBarProps) {
  const { colors, radius } = useTheme();
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <View
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        flex: 1,
        height: 12,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.outline,
        backgroundColor: colors.surfaceAlt,
        overflow: 'hidden',
      }}
    >
      <View
        testID={`${testID}-fill`}
        style={{
          width: `${pct}%`,
          height: '100%',
          backgroundColor: low ? colors.timerLow : colors.accent,
        }}
      />
    </View>
  );
}

/** "1:05" from milliseconds (rounded up, so 0:00 only when the time is really up). */
export function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
