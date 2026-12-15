import { View } from 'react-native';

import { Button } from '../../components/Button';
import { FlashCards } from '../../components/FlashCards';
import { Text } from '../../components/Text';
import { useT } from '../../i18n';
import { useProgress } from '../../stores/progress';
import { useSettings, type AnswerLayout } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';
import { deckColor } from '../round/CategoryDeck';

const ROWS = ['onboarding.example.r1', 'onboarding.example.r2', 'onboarding.example.r3'] as const;

export interface LayoutTipProps {
  /** Another sheet (the Pro cards) is open; the tip waits for the next visit to Home. */
  blocked: boolean;
}

/**
 * After the first finished game, Home shows once how the two answer layouts look (BJ-483), as
 * flash cards like the Pro benefits: List and Cards, each with a small picture. The choice is no
 * longer asked in the intro, where a new player could not know what it meant.
 */
export function LayoutTip({ blocked }: LayoutTipProps) {
  const t = useT();
  const due = useProgress((s) => s.gamesFinished > 0 && !s.layoutTipShown);
  const layout = useSettings((s) => s.answerLayout);
  if (!due || blocked) return null;

  const name = (l: AnswerLayout) =>
    t(l === 'list' ? 'settings.answerLayoutList' : 'settings.answerLayoutCards');
  const other: AnswerLayout = layout === 'list' ? 'cards' : 'list';
  const close = (answerLayout: AnswerLayout) => {
    useSettings.getState().update({ answerLayout });
    useProgress.getState().markLayoutTip();
  };

  return (
    <FlashCards
      testID="layout-tip-cards"
      title={t('layoutTip.title')}
      subtitle={t('layoutTip.current', { layout: name(layout) })}
      cards={[
        {
          key: 'list',
          title: name('list'),
          body: t('layoutTip.listBody'),
          art: <ListArt />,
        },
        {
          key: 'cards',
          title: name('cards'),
          body: t('layoutTip.cardsBody'),
          art: <CardsArt />,
        },
      ]}
      pageLabel={(n, total) => t('layoutTip.page', { n, total })}
      swipeHint={t('promo.swipe')}
      onClose={() => close(layout)}
      footer={
        <>
          <Button
            label={t('layoutTip.try', { layout: name(other) })}
            onPress={() => close(other)}
          />
          <Button
            variant="link"
            label={t('layoutTip.keep', { layout: name(layout) })}
            onPress={() => close(layout)}
          />
        </>
      }
    />
  );
}

/** A small list: every category with its field, one under the other. */
function ListArt() {
  const t = useT();
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      testID="layout-art-list"
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: 'stretch',
        gap: spacing.xs,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: colors.outline,
        backgroundColor: colors.surface,
      }}
    >
      {ROWS.map((row) => (
        <View key={row} style={{ gap: 2 }}>
          <Text variant="caption" color="textMuted">
            {t(`${row}.category`)}
          </Text>
          <View
            style={{
              borderWidth: 2,
              borderColor: colors.outline,
              borderRadius: radius.sm,
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
            }}
          >
            <Text variant="caption">{t(`${row}.answer`)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** A small card: one category, big, with the letter behind it and the dots at the side. */
function CardsArt() {
  const t = useT();
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      testID="layout-art-cards"
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: 'stretch',
        height: 132,
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: colors.outline,
        backgroundColor: deckColor(colors, 2),
        padding: spacing.sm,
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <Text
        variant="display"
        style={{ position: 'absolute', right: spacing.lg, top: -8, fontSize: 96, opacity: 0.16 }}
      >
        {t('onboarding.example.letter')}
      </Text>
      <Text variant="bodyBold">{t('onboarding.example.r1.category').toUpperCase()}</Text>
      <View
        style={{
          marginTop: spacing.xs,
          marginRight: spacing.lg,
          borderWidth: 2,
          borderColor: colors.outline,
          borderRadius: radius.sm,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
        }}
      >
        <Text variant="bodyBold">{t('onboarding.example.r1.answer')}</Text>
      </View>
      <View style={{ position: 'absolute', right: spacing.sm, top: 24, gap: 6 }}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              width: 8,
              height: i === 0 ? 20 : 8,
              borderRadius: radius.pill,
              backgroundColor: i === 0 ? colors.accent : colors.textMuted,
            }}
          />
        ))}
      </View>
    </View>
  );
}
