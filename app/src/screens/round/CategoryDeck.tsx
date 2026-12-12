import { useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type GestureResponderEvent } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

/** A vertical swipe at least this long (dp) changes the category. */
export const SWIPE_MIN = 40;

/** The step a swipe makes: up = next category, down = previous one, else 0. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dy) < SWIPE_MIN || Math.abs(dy) <= Math.abs(dx)) return 0;
  return dy < 0 ? 1 : -1;
}

export interface CategoryDeckProps {
  labels: readonly string[];
  filled: readonly boolean[];
  current: number;
  onSelect: (index: number) => void;
  /** The one answer input, bound to the current category. */
  children: ReactNode;
}

/**
 * The "cards" answer layout (BJ-463): one category at a time with the input in focus. On top the
 * current category between its neighbours, each with a tick when filled; a swipe up or down moves
 * to the next or previous one; the side menu lists every category for a quick jump. The caller
 * keeps one input mounted and only changes the category it is bound to, so the keyboard stays open.
 */
export function CategoryDeck({ labels, filled, current, onSelect, children }: CategoryDeckProps) {
  const t = useT();
  const { colors, spacing, radius, size } = useTheme();
  const start = useRef<{ x: number; y: number } | null>(null);
  const total = labels.length;
  const go = (i: number) => {
    if (i >= 0 && i < total && i !== current) onSelect(i);
  };
  const tick = (i: number) => (filled[i] ? ' ✓' : '');
  const stateLabel = (i: number) =>
    t(filled[i] ? 'answering.deck.filled' : 'answering.deck.empty', { category: labels[i] ?? '' });

  const onTouchStart = (e: GestureResponderEvent) => {
    start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const from = start.current;
    start.current = null;
    if (!from) return;
    const step = swipeStep(e.nativeEvent.pageX - from.x, e.nativeEvent.pageY - from.y);
    if (step !== 0) go(current + step);
  };

  const neighbour = (i: number, testID: string) =>
    i >= 0 && i < total ? (
      <Pressable
        testID={testID}
        onPress={() => go(i)}
        accessibilityRole="button"
        accessibilityLabel={stateLabel(i)}
        style={{ flex: 1, minHeight: size.tap, justifyContent: 'center' }}
      >
        <Text variant="caption" color="textMuted" center numberOfLines={2}>
          {labels[i]}
          {tick(i)}
        </Text>
      </Pressable>
    ) : (
      <View style={{ flex: 1 }} />
    );

  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: spacing.sm }}>
      <View
        testID="deck-card"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ flex: 1, gap: spacing.md }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {neighbour(current - 1, 'deck-prev')}
          <Text
            testID="deck-current"
            variant="h2"
            center
            numberOfLines={2}
            accessibilityRole="header"
            style={{ flex: 2 }}
          >
            {labels[current]}
            {tick(current)}
          </Text>
          {neighbour(current + 1, 'deck-next')}
        </View>
        <Text testID="deck-position" variant="caption" color="textMuted" center>
          {`${current + 1}/${total}`}
        </Text>
        {children}
        <Text variant="caption" color="textMuted" center>
          {t('answering.deck.swipe')}
        </Text>
      </View>
      <ScrollView
        testID="deck-menu"
        accessibilityLabel={t('answering.deck.menu')}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, width: 112 }}
        contentContainerStyle={{ gap: spacing.xs }}
      >
        {labels.map((label, i) => (
          <Pressable
            // The labels of one round never change order.
            key={i}
            testID={`deck-item-${i}`}
            onPress={() => go(i)}
            accessibilityRole="button"
            accessibilityLabel={stateLabel(i)}
            accessibilityState={{ selected: i === current }}
            style={{
              minHeight: size.tap,
              justifyContent: 'center',
              paddingHorizontal: spacing.xs,
              borderRadius: radius.sm,
              borderWidth: i === current ? 2 : 0,
              borderColor: colors.outline,
              backgroundColor: i === current ? colors.surfaceAlt : 'transparent',
            }}
          >
            <Text variant="caption" numberOfLines={2}>
              {filled[i] ? '✓ ' : '○ '}
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
