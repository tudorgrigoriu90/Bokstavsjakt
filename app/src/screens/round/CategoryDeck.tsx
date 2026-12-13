import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, View, type GestureResponderEvent } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useReducedMotion } from '@/lib/useReducedMotion';
import type { ColorTokens } from '@/theme/tokens';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A vertical swipe at least this long (dp) changes the category. */
export const SWIPE_MIN = 40;

const DECK_COLORS = [
  'deck1',
  'deck2',
  'deck3',
  'deck4',
  'deck5',
  'deck6',
  'deck7',
  'deck8',
] as const satisfies readonly (keyof ColorTokens)[];

/** The pastel of a category (BJ-466): one per position, repeating after eight. */
export function deckColor(colors: ColorTokens, index: number): string {
  return colors[DECK_COLORS[index % DECK_COLORS.length] ?? 'deck1'];
}

/** The step a swipe makes: up = next category, down = previous one, else 0. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dy) < SWIPE_MIN || Math.abs(dy) <= Math.abs(dx)) return 0;
  return dy < 0 ? 1 : -1;
}

/** Lets the side menu keep its own scrolling out of the screen-wide swipe. */
const IgnoreSwipe = createContext<() => void>(() => undefined);

export interface DeckSwipeAreaProps {
  /** Off in the list layout: the children render as they are. */
  enabled: boolean;
  current: number;
  total: number;
  onSelect: (index: number) => void;
  children: ReactNode;
}

/**
 * The whole answering screen as the swipe surface of the cards layout (BJ-466): an up or down
 * swipe anywhere moves to the next or previous category; a touch that starts in the side menu
 * does not (the menu scrolls, and a tap on it jumps).
 */
export function DeckSwipeArea({ enabled, current, total, onSelect, children }: DeckSwipeAreaProps) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const ignored = useRef(false);
  const ignore = () => {
    ignored.current = true;
  };
  if (!enabled) return children;
  const onTouchStart = (e: GestureResponderEvent) => {
    start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const from = start.current;
    const skip = ignored.current;
    start.current = null;
    ignored.current = false;
    if (!from || skip) return;
    const step = swipeStep(e.nativeEvent.pageX - from.x, e.nativeEvent.pageY - from.y);
    const target = current + step;
    if (step !== 0 && target >= 0 && target < total) onSelect(target);
  };
  return (
    <IgnoreSwipe.Provider value={ignore}>
      <View
        testID="deck-swipe"
        style={{ flex: 1 }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {children}
      </View>
    </IgnoreSwipe.Provider>
  );
}

export interface CategoryDeckProps {
  labels: readonly string[];
  filled: readonly boolean[];
  current: number;
  onSelect: (index: number) => void;
  /** The one answer input, bound to the current category. */
  children: ReactNode;
}

/** How far the neighbouring cards show above and below the current one (dp). */
const PEEK = 40;

/**
 * The "cards" answer layout (BJ-463, BJ-466): a vertical carousel of pastel cards, one category
 * at a time, with the neighbours peeking above and below and a side menu for a quick jump. The
 * caller keeps one input mounted and only changes the category it is bound to, so the keyboard
 * stays open; it wraps the screen in `DeckSwipeArea` for the swipes.
 */
export function CategoryDeck({ labels, filled, current, onSelect, children }: CategoryDeckProps) {
  const t = useT();
  const { colors, spacing, radius, size, border } = useTheme();
  const reduced = useReducedMotion();
  const ignoreSwipe = useContext(IgnoreSwipe);
  const total = labels.length;
  const [anim] = useState(() => new Animated.Value(1));
  const [from, setFrom] = useState({ current, direction: 1 });
  if (from.current !== current) setFrom({ current, direction: current > from.current ? 1 : -1 });

  useEffect(() => {
    // The new card slides in from the side it came from; only a fade with reduced motion.
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? motion.reduced.normal : motion.normal,
      useNativeDriver: true,
    }).start();
  }, [current, reduced, anim]);

  const translateY = reduced
    ? 0
    : anim.interpolate({ inputRange: [0, 1], outputRange: [from.direction * 32, 0] });
  const mark = (i: number) => (filled[i] ? ' ✓' : '');
  const stateLabel = (i: number) =>
    t(filled[i] ? 'answering.deck.filled' : 'answering.deck.empty', { category: labels[i] ?? '' });

  const peek = (i: number, edge: 'top' | 'bottom') =>
    i >= 0 && i < total ? (
      <Pressable
        testID={edge === 'top' ? 'deck-prev' : 'deck-next'}
        onPress={() => onSelect(i)}
        accessibilityRole="button"
        accessibilityLabel={stateLabel(i)}
        style={{
          position: 'absolute',
          left: spacing.lg,
          right: spacing.lg,
          height: PEEK * 2,
          [edge]: -PEEK,
          justifyContent: edge === 'top' ? 'flex-end' : 'flex-start',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: radius.lg,
          borderWidth: border.thin,
          borderColor: colors.outline,
          backgroundColor: deckColor(colors, i),
          opacity: 0.8,
        }}
      >
        <Text variant="bodyBold" numberOfLines={1}>
          {labels[i]}
          {mark(i)}
        </Text>
      </Pressable>
    ) : null;

  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: spacing.sm }}>
      <View style={{ flex: 1, overflow: 'hidden', paddingVertical: PEEK }}>
        {peek(current - 1, 'top')}
        {peek(current + 1, 'bottom')}
        <Animated.View
          testID="deck-card"
          style={{
            flex: 1,
            padding: spacing.lg,
            gap: spacing.sm,
            borderRadius: radius.lg * 2,
            borderWidth: border.thin,
            borderColor: colors.outline,
            backgroundColor: deckColor(colors, current),
            opacity: anim,
            transform: [{ translateY }],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
            <Text
              testID="deck-current"
              variant="h2"
              numberOfLines={2}
              accessibilityRole="header"
              style={{ flex: 1 }}
            >
              {labels[current]}
              {mark(current)}
            </Text>
            <Text testID="deck-position" variant="label" color="textMuted">
              {`${current + 1} / ${total}`}
            </Text>
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>{children}</View>
          <Text variant="caption" color="textMuted" center>
            {`↑ ${t('answering.deck.swipe')} ↓` /* i18n-ignore: arrow glyphs */}
          </Text>
        </Animated.View>
      </View>
      <ScrollView
        testID="deck-menu"
        accessibilityLabel={t('answering.deck.menu')}
        keyboardShouldPersistTaps="handled"
        onTouchStart={ignoreSwipe}
        style={{ flexGrow: 0, width: 108 }}
        contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.xs }}
      >
        {labels.map((label, i) => (
          <Pressable
            // The labels of one round never change order.
            key={i}
            testID={`deck-item-${i}`}
            onPress={() => i !== current && onSelect(i)}
            accessibilityRole="button"
            accessibilityLabel={stateLabel(i)}
            accessibilityState={{ selected: i === current }}
            style={{
              minHeight: size.tap,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              paddingHorizontal: spacing.sm,
              borderRadius: radius.md,
              borderWidth: i === current ? border.thick : 0,
              borderColor: colors.primary,
              backgroundColor: i === current ? colors.surfaceAlt : 'transparent',
            }}
          >
            <View
              style={{
                width: 14,
                height: 14,
                borderRadius: radius.pill,
                borderWidth: border.thin,
                borderColor: colors.outline,
                backgroundColor: deckColor(colors, i),
              }}
            />
            <Text
              variant="caption"
              numberOfLines={2}
              style={{ flex: 1, fontWeight: i === current ? '700' : undefined }}
            >
              {label}
            </Text>
            {filled[i] ? (
              <Text variant="caption" color="successText" importantForAccessibility="no">
                {'✓' /* i18n-ignore: glyph */}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
