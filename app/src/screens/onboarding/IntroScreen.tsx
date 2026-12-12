import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';

import { Button } from '../../components/Button';
import { Kubi } from '../../components/Kubi';
import { LetterTile } from '../../components/LetterTile';
import { Ornament } from '../../components/Ornament';
import { Screen } from '../../components/Screen';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Text } from '../../components/Text';
import { useT, type TKey } from '../../i18n';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { useSettings, type AnswerLayout } from '../../stores/settings';
import { motion } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';

interface Card {
  title: TKey;
  body: TKey;
  letter?: string;
}

const CARDS: readonly [Card, Card, Card] = [
  { title: 'onboarding.card1.title', body: 'onboarding.card1.body', letter: 'Ö' },
  { title: 'onboarding.card2.title', body: 'onboarding.card2.body' },
  { title: 'onboarding.card3.title', body: 'onboarding.card3.body' },
];

export interface IntroScreenProps {
  /** Called when the last card is finished or "Hoppa över" is pressed. */
  onDone: () => void;
}

/** ≤ 3 skippable intro cards (FR-001, docs/design/01-onboarding.md step A). */
export function IntroScreen({ onDone }: IntroScreenProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const { colors, spacing, radius } = useTheme();
  const [index, setIndex] = useState<0 | 1 | 2>(0);
  const [anim] = useState(() => new Animated.Value(1));
  const layout = useSettings((s) => s.answerLayout);
  const update = useSettings((s) => s.update);

  useEffect(() => {
    // Slide + fade normally; cross-fade only with reduced motion (NFR-ACC-4).
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? motion.reduced.normal : motion.normal,
      useNativeDriver: true,
    }).start();
  }, [index, reduced, anim]);

  const card = CARDS[index];
  const last = index === CARDS.length - 1;
  const translateX = reduced ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <Screen
      footer={
        <Button
          label={t(last ? 'onboarding.start' : 'onboarding.next')}
          onPress={() => (last ? onDone() : setIndex(index === 0 ? 1 : 2))}
        />
      }
    >
      <View style={{ alignItems: 'flex-end' }}>
        <Button
          variant="link"
          label={t('onboarding.skip')}
          onPress={onDone}
          style={{ alignSelf: 'flex-end' }}
        />
      </View>
      <Animated.View
        testID="intro-card"
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.lg,
          opacity: anim,
          transform: [{ translateX }],
        }}
      >
        {card.letter ? (
          // The start card: Kubi greets next to the letter (BJ-339).
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Kubi pose="wink" size={112} accessibilityLabel={t('a11y.kubi')} />
            <LetterTile
              letter={card.letter}
              accessibilityLabel={t('a11y.letterTile', { letter: card.letter })}
            />
          </View>
        ) : (
          <Ornament kind={index === 1 ? 'leaf' : 'flower'} />
        )}
        <Text variant="h1" center accessibilityRole="header">
          {t(card.title)}
        </Text>
        <Text center>{t(card.body)}</Text>
        {index === 0 ? (
          // More languages are available (BJ-351); the choice was made on the screen before.
          <Text center variant="caption" color="textMuted">
            {t('onboarding.languages')}
          </Text>
        ) : null}
        {index === 0 ? (
          // The answer layout (BJ-464): list or one category per card; also in Settings.
          <View style={{ alignSelf: 'stretch' }}>
            <SegmentedControl<AnswerLayout>
              label={t('onboarding.layout')}
              value={layout}
              onChange={(answerLayout) => update({ answerLayout })}
              options={[
                { value: 'list', label: t('settings.answerLayoutList') },
                { value: 'cards', label: t('settings.answerLayoutCards') },
              ]}
            />
            <Text variant="caption" color="textMuted" center>
              {t('onboarding.layoutHelp')}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={t('onboarding.page', { n: index + 1, total: CARDS.length })}
        style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}
      >
        {CARDS.map((c, i) => (
          <View
            key={c.title}
            style={{
              width: 10,
              height: 10,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: colors.outline,
              backgroundColor: i === index ? colors.outline : 'transparent',
            }}
          />
        ))}
      </View>
    </Screen>
  );
}
