import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, ScrollView, View } from 'react-native';

import { deckColor } from '../screens/round/CategoryDeck';
import { shape } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface FlashCard {
  key: string;
  /** The picture at the top of the card (an icon or a small illustration). */
  art: ReactNode;
  title: string;
  body: string;
}

export interface FlashCardsProps {
  title: string;
  subtitle?: string;
  cards: readonly FlashCard[];
  /** The screen-reader name of the page dots, e.g. "Card 2 of 3". */
  pageLabel: (n: number, total: number) => string;
  /** The "swipe to see more" line under the dots. */
  swipeHint: string;
  /** The buttons under the cards. */
  footer: ReactNode;
  /** Android's back closes. */
  onClose: () => void;
  testID?: string;
}

/** Share of the carousel's width one card takes, so the next card peeks in and invites a swipe. */
const CARD_SHARE = 0.84;
/** Card width before the carousel has measured itself. */
const FALLBACK_CARD = 260;

/**
 * Pastel flash cards in a modal, swiped left and right (BJ-474): the Pro benefits and the answer
 * layout tip (BJ-483) share it. Screen readers step the cards with the dots' adjustable control.
 */
export function FlashCards({
  title,
  subtitle,
  cards,
  pageLabel,
  swipeHint,
  footer,
  onClose,
  testID = 'flash-cards',
}: FlashCardsProps) {
  const { colors, radius, spacing } = useTheme();
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  const cardWidth = width > 0 ? Math.round(width * CARD_SHARE) : FALLBACK_CARD;
  const step = cardWidth + spacing.md;
  const last = cards.length - 1;
  const show = (i: number) => {
    const next = Math.max(0, Math.min(last, i));
    setIndex(next);
    list.current?.scrollTo({ x: next * step, animated: true });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', paddingVertical: spacing.lg }}>
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.scrim,
            opacity: 0.8,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: colors.accent,
            marginHorizontal: spacing.md,
            paddingVertical: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
            <Text variant="h2" accessibilityRole="header" center>
              {title}
            </Text>
            {subtitle ? (
              <Text color="textMuted" center>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <ScrollView
            ref={list}
            testID={testID}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEventThrottle={32}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / step);
              setIndex(Math.max(0, Math.min(last, i)));
            }}
            contentContainerStyle={{
              paddingHorizontal: Math.max(spacing.md, (width - cardWidth) / 2),
              gap: spacing.md,
            }}
          >
            {cards.map((c, i) => (
              <View
                key={c.key}
                style={{
                  width: cardWidth,
                  marginRight: shape.shadowOffset,
                  marginBottom: shape.shadowOffset,
                }}
              >
                <View
                  style={{
                    position: 'absolute',
                    left: shape.shadowOffset,
                    top: shape.shadowOffset,
                    right: -shape.shadowOffset,
                    bottom: -shape.shadowOffset,
                    borderRadius: radius.lg,
                    backgroundColor: colors.shadow,
                  }}
                />
                <View
                  style={{
                    backgroundColor: deckColor(colors, i),
                    borderRadius: radius.lg,
                    borderWidth: 2,
                    borderColor: colors.outline,
                    padding: spacing.lg,
                    minHeight: 260,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: spacing.md,
                  }}
                >
                  {c.art}
                  <Text variant="h3" center>
                    {c.title}
                  </Text>
                  <Text center>{c.body}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={pageLabel(index + 1, cards.length)}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) =>
              show(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
            }
            style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}
          >
            {cards.map((c, i) => (
              <View
                key={c.key}
                style={{
                  width: i === index ? 22 : 10,
                  height: 10,
                  borderRadius: radius.pill,
                  borderWidth: 2,
                  borderColor: colors.outline,
                  backgroundColor: i === index ? colors.accent : 'transparent',
                }}
              />
            ))}
          </View>
          <Text variant="caption" color="textMuted" center importantForAccessibility="no">
            {swipeHint}
          </Text>
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>{footer}</View>
        </View>
      </View>
    </Modal>
  );
}
