import type { ContentLang } from '@bokstavsjakt/content';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { ExampleWords } from '@/components/ExampleWords';
import { SectionHeader } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { labelText, useLanguage, useT } from '@/i18n';
import type { LocalGame } from '@/solo/localGame';
import { useTheme } from '@/theme/useTheme';

export interface LocalGameResultScreenProps {
  game: LocalGame;
  /** The headline, e.g. "Plats 2 av 4 · 25 p" or "Anna vinner!". */
  summary: string;
  /** The game country: example words for missed categories come from its lists (BJ-485). */
  lang: ContentLang;
  onAgain: () => void;
  onDone: () => void;
}

/**
 * Result of a game on one device — against bots (BJ-218) or pass-and-play (BJ-219): standings,
 * then every answer per category.
 */
export function LocalGameResultScreen({
  game,
  summary,
  lang,
  onAgain,
  onDone,
}: LocalGameResultScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing } = useTheme();
  const nameOf = (name: string | null) => name ?? t('solo.you');
  const row = {
    minHeight: 48,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
    paddingVertical: spacing.xs,
  };
  return (
    <Screen
      header={<TopBar title={t('solo.resultTitle')} onBack={onDone} backLabel={t('a11y.back')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            variant="secondary"
            label={t('solo.again')}
            onPress={onAgain}
            style={{ flex: 1 }}
          />
          <Button label={t('common.done')} onPress={onDone} style={{ flex: 1 }} />
        </View>
      }
    >
      <Text variant="h2" center>
        {summary}
      </Text>
      <SectionHeader title={t('solo.standings')} />
      {game.players.map((p) => (
        <View
          key={p.id}
          accessible
          accessibilityLabel={t('solo.standingA11y', {
            rank: p.rank,
            name: nameOf(p.name),
            points: p.total,
          })}
          style={row}
        >
          <Text variant="bodyBold" style={{ minWidth: 32 }}>
            {`${p.rank}.` /* i18n-ignore: rank number */}
          </Text>
          <Text variant={p.name === null ? 'bodyBold' : 'body'} style={{ flex: 1 }}>
            {nameOf(p.name)}
          </Text>
          <Text variant="bodyBold">{t('solo.points', { points: p.total })}</Text>
        </View>
      ))}
      {game.categories.map((category, ci) => (
        <View key={category.id}>
          <SectionHeader title={labelText(category.name, language)} />
          {game.players.map((p) => {
            const answer = p.answers[ci] || t('solo.emptyAnswer');
            const points = Number(p.points[ci]);
            return (
              <View
                key={p.id}
                accessible
                accessibilityLabel={t('solo.answerA11y', { name: nameOf(p.name), answer, points })}
                style={row}
              >
                <Text variant="label" color="textMuted" style={{ minWidth: 72 }}>
                  {nameOf(p.name)}
                </Text>
                <Text
                  variant="bodyBold"
                  color={p.valid[ci] ? 'text' : 'textMuted'}
                  style={{ flex: 1 }}
                >
                  {answer}
                </Text>
                <Text variant="bodyBold">{t('solo.points', { points })}</Text>
              </View>
            );
          })}
          {/* BJ-485: someone missed this category: a few words to look up. */}
          {game.players.some((p) => !p.valid[ci]) ? (
            <ExampleWords dict={category.dict} letter={game.letter} lang={lang} />
          ) : null}
        </View>
      ))}
      <Text variant="caption" color="textMuted">
        {t('solo.tip')}
      </Text>
    </Screen>
  );
}
