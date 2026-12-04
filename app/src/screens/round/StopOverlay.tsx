import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { haptic, playSound } from '@/lib/feedback';
import { remainingMs } from '@/realtime/clock';
import { useAnswers } from '@/stores/answers';
import { useTheme } from '@/theme/useTheme';

import { useNow } from './useNow';

export interface StopOverlayProps {
  snapshot: RoomSnapshot;
  clockOffsetMs: number;
}

/**
 * STOPP / grace overlay (docs/design/09, BJ-176): who stopped (or "Tiden är ute!"), the 3 s
 * grace countdown to `graceUntil` and the delivery status of my answers. It covers the top of
 * the answering screen only, so the fields below stay editable during the grace period.
 */
export function StopOverlay({ snapshot, clockOffsetMs }: StopOverlayProps) {
  const t = useT();
  const { colors, spacing, border, radius } = useTheme();
  const now = useNow(200);
  const status = useAnswers((s) => s.status);
  const round = snapshot.round;
  const stoppedBy = round?.stoppedBy ?? null;
  const name = snapshot.players.find((p) => p.userId === stoppedBy)?.nickname ?? null;
  const line =
    stoppedBy === null
      ? t('stop.timeUp')
      : stoppedBy === snapshot.me.userId
        ? t('stop.byYou')
        : name
          ? t('stop.byPlayer', { name })
          : t('stop.title');
  const left = remainingMs(round?.graceUntil, clockOffsetMs, now) ?? 0;
  const seconds = Math.ceil(left / 1000);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(
      t('a11y.stop', { line, seconds: Math.max(1, seconds) }),
    );
    void haptic('impact');
    void playSound('stop');
    // Once when the overlay appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let detail: string;
  switch (status) {
    case 'sent':
      detail = t('stop.sent');
      break;
    case 'retrying':
      detail = t('stop.sendFailed');
      break;
    case 'too_late':
    case 'failed':
      detail = t('stop.tooLate');
      break;
    default:
      detail = t('stop.grace');
  }

  return (
    <View
      testID="stop-overlay"
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        padding: spacing.lg,
        paddingTop: spacing.xxxl,
      }}
    >
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: 0.72 }]}
      />
      <Card raised style={{ alignItems: 'center', gap: spacing.sm }}>
        <Text variant="display" center importantForAccessibility="no">
          {t('stop.title')}
        </Text>
        <Text variant="h2" center>
          {line}
        </Text>
        {status === 'idle' || status === 'sending' ? (
          <View
            testID="grace-ring"
            importantForAccessibility="no-hide-descendants"
            style={{
              width: 56,
              height: 56,
              borderRadius: radius.pill,
              borderWidth: border.thick,
              borderColor: colors.outline,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="h2" color="onAccent">
              {String(seconds)}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {status === 'sending' || status === 'retrying' ? (
            <ActivityIndicator color={colors.text} testID="sending" />
          ) : null}
          <Text center accessibilityLiveRegion="polite">
            {status === 'sent' ? `✓ ${detail}` /* i18n-ignore: check glyph */ : detail}
          </Text>
        </View>
        {status === 'sent' ? (
          <Text variant="caption" color="textMuted" center>
            {t('stop.waitingAll')}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}
