import type { ContentLang } from '@bokstavsjakt/content';
import { Share, View } from 'react-native';

import type { DailyResult } from '@/api/daily';
import { Button } from '@/components/Button';
import { ExampleWords } from '@/components/ExampleWords';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT, type Translate } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

export interface DailyResultsProps {
  result: DailyResult;
  /** Category names in play order. */
  categories: readonly string[];
  /**
   * Word list per category and the game country (BJ-485): a missed category shows a few words to
   * look up. Without them no examples are shown.
   */
  dicts?: readonly (string | null)[];
  lang?: ContentLang;
  /** Opened again on a day already played (BJ-213 AC3). */
  alreadyPlayed: boolean;
  onBack: () => void;
  onOpenLeaderboard?: () => void;
}

/** 10 = rare, 4 = common (FR-071 rarity points 10/7/4); 7 has no label. */
function rarityKey(points: number): 'daily.rarity.rare' | 'daily.rarity.common' | null {
  if (points === 10) return 'daily.rarity.rare';
  if (points === 4) return 'daily.rarity.common';
  return null;
}

export function summaryText(t: Translate, r: DailyResult, withPlayers = false): string {
  // Before midnight: the intermediate total and rank (BJ-415); points per answer stay hidden.
  if (!r.final) {
    if (r.rank === null) {
      const valid = r.answers.filter((a) => a.valid).length;
      return t('daily.pendingSummary', { letter: r.letter, valid, count: r.answers.length });
    }
    return t('daily.intermediateSummary', { letter: r.letter, points: r.total, rank: r.rank });
  }
  if (r.rank === null) return t('daily.summaryNoRank', { letter: r.letter, points: r.total });
  return withPlayers
    ? t('daily.shareSummary', {
        letter: r.letter,
        points: r.total,
        rank: r.rank,
        players: r.players,
      })
    : t('daily.summary', { letter: r.letter, points: r.total, rank: r.rank });
}

/**
 * Dagens resultat (docs/design/13): per-answer validity and rarity points, share, leaderboard.
 * Until midnight the total and rank are intermediate and the points per answer hidden (BJ-415).
 */
export function DailyResults({
  result,
  categories,
  dicts = [],
  lang,
  alreadyPlayed,
  onBack,
  onOpenLeaderboard,
}: DailyResultsProps) {
  const t = useT();
  const { spacing, colors } = useTheme();

  const share = () => {
    const lines = [
      t('daily.shareTitle', { date: result.date }),
      summaryText(t, result, true),
      ...(result.streak > 0 ? [`🔥 ${t('daily.shareStreak', { count: result.streak })}`] : []),
    ];
    void Share.share({ message: lines.join('\n') });
  };

  return (
    <Screen
      header={<TopBar title={t('daily.resultsTitle')} onBack={onBack} backLabel={t('a11y.back')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" label={t('daily.share')} onPress={share} />
          </View>
          {onOpenLeaderboard ? (
            <View style={{ flex: 1 }}>
              <Button label={t('daily.leaderboard')} onPress={onOpenLeaderboard} />
            </View>
          ) : null}
        </View>
      }
    >
      {alreadyPlayed ? (
        <Text color="textMuted" center>
          {t('daily.alreadyPlayed')}
        </Text>
      ) : null}
      <Text variant="h1" center accessibilityRole="header">
        {summaryText(t, result)}
      </Text>
      {result.streak > 0 ? <Text center>{t('daily.streak', { count: result.streak })}</Text> : null}
      {result.answers.map((a, i) => {
        const category = categories[i] ?? '';
        const answer = a.text.trim() === '' ? t('daily.empty') : a.text;
        const rarity = a.valid && result.final ? rarityKey(a.points) : null;
        const note = rarity
          ? t(rarity)
          : !a.valid && a.text.trim() !== ''
            ? t('daily.unknownWord')
            : null;
        const label = [
          category,
          answer,
          t(a.valid ? 'daily.valid' : 'daily.invalid'),
          ...(result.final ? [t('daily.pointsA11y', { points: a.points })] : []),
          ...(note ? [note] : []),
        ].join(', ');
        return (
          <View key={`${i}-${category}`}>
            <View
              accessible
              accessibilityLabel={label}
              style={{
                minHeight: 48,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.outline,
              }}
            >
              <Text color="textMuted" style={{ width: 72 }}>
                {category}
              </Text>
              <Text variant="bodyBold" style={{ flex: 1 }}>
                {answer}
              </Text>
              <Text color={a.valid ? 'success' : 'dangerText'}>
                {a.valid ? '✓' : '✕' /* i18n-ignore: validity glyph */}
              </Text>
              {result.final ? (
                <Text style={{ minWidth: 40 }}>{t('common.points', { count: a.points })}</Text>
              ) : null}
              {note ? (
                <Text variant="caption" color="textMuted">
                  {note}
                </Text>
              ) : null}
            </View>
            {!a.valid && lang ? (
              <ExampleWords dict={dicts[i] ?? null} letter={result.letter} lang={lang} />
            ) : null}
          </View>
        );
      })}
      {result.final ? null : (
        <Text variant="caption" color="textMuted">
          {t('daily.pending')}
        </Text>
      )}
    </Screen>
  );
}
