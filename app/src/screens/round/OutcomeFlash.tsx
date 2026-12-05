import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { callRpc } from '@/api/rpc';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import type { ReviewGroup } from './ReviewCard';

type Decided = ReviewGroup & { outcome: NonNullable<ReviewGroup['outcome']> };
const isDecided = (g: ReviewGroup): g is Decided => g.outcome !== null;

/** How long the outcome of the closed category stays up. */
export const FLASH_MS = 4000;
/** Rows shown at most (invalid first); the rest is summed up as "+N till". */
const FLASH_ROWS = 4;

export interface OutcomeFlashProps {
  roomId: string;
  roundId: string;
  /** The category that just closed. */
  categoryIndex: number;
  category: string;
}

/**
 * The outcome of the category that just closed (BJ-183 AC4, FR-042): "giltigt" / "ogiltigt"
 * with the report count, as ✓ / ✕ badges with words (never colour alone, NFR-ACC-2). It reads
 * `get_review` for the closed category, whose groups carry `outcome` (BJ-336), and goes away
 * after FLASH_MS or on "Stäng". It has no animation, so reduced motion needs nothing extra. If
 * the category is still open or the fetch fails, nothing is shown: the round results carry the
 * same verdicts.
 */
export function OutcomeFlash({ roomId, roundId, categoryIndex, category }: OutcomeFlashProps) {
  const t = useT();
  const { colors, radius, spacing } = useTheme();
  const [groups, setGroups] = useState<Decided[] | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let alive = true;
    callRpc('get_review', { roomId, roundId, categoryIndex }).then(
      (res) => {
        if (alive) setGroups(res.groups.filter(isDecided));
      },
      () => undefined,
    );
    const timer = setTimeout(() => setOpen(false), FLASH_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [roomId, roundId, categoryIndex]);

  if (!open || !groups || groups.length === 0) return null;

  const invalid = groups.filter((g) => !g.outcome.valid);
  const valid = groups.filter((g) => g.outcome.valid);
  const shown = [...invalid, ...valid].slice(0, FLASH_ROWS);
  const hidden = groups.length - shown.length;

  const rowLabel = (g: Decided) => {
    const { reports } = g.outcome;
    if (g.outcome.valid) return t('review.outcome.rowValid', { answer: g.display });
    if (reports === 0) return t('review.outcome.rowInvalidAuto', { answer: g.display });
    return t('review.outcome.rowInvalid', {
      answer: g.display,
      reports: t('review.outcome.reports', { count: reports }),
    });
  };

  return (
    <View
      testID="outcome-flash"
      accessibilityLiveRegion="polite"
      style={{
        gap: spacing.xs,
        padding: spacing.sm,
        marginBottom: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: colors.outline,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Text variant="label" accessibilityRole="header">
        {t('review.outcome.summary', {
          category,
          valid: t('review.outcome.validCount', { count: valid.length }),
          invalid: t('review.outcome.invalidCount', { count: invalid.length }),
        })}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {shown.map((g) => (
          <Badge key={g.key} variant={g.outcome.valid ? 'known' : 'invalid'} label={rowLabel(g)} />
        ))}
        {hidden > 0 ? (
          <Text variant="caption" color="textMuted">
            {t('review.outcome.more', { count: hidden })}
          </Text>
        ) : null}
      </View>
      <Button variant="tertiary" label={t('common.close')} onPress={() => setOpen(false)} />
    </View>
  );
}
