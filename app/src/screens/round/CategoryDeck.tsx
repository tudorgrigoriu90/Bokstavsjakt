import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from 'react-native';

import { Button } from '@/components/Button';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useKeyboardVisible } from '@/lib/useKeyboardVisible';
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

/** Lets the dot rail keep its own gestures out of the screen-wide swipe. */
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
 * swipe anywhere moves to the next or previous category; a touch that starts on the dot rail
 * does not (the rail has its own tap and hold-and-slide, BJ-475).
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
  /** Every answer as typed, for the review list. */
  answers: readonly string[];
  current: number;
  onSelect: (index: number) => void;
  /** The round's letter, drawn large behind the category. */
  letter: string;
  /** Bumped to shake the answer (a wrong first letter on "Nästa"). */
  shake?: number;
  /** The review list of every answer is open. */
  review: boolean;
  onReview: (open: boolean) => void;
  /** Solo and daily: the review list sends the answers; rooms end with STOPP or the clock. */
  onFinish?: () => void;
  busy?: boolean;
  /** The one answer input, bound to the current category. */
  children: ReactNode;
}

/** Height of one slot on the dot rail (dp); the touch position picks the slot. */
export const RAIL_PITCH = 28;
/** Holding a dot this long shows its category without moving (ms). */
export const RAIL_HOLD_MS = 400;
const RAIL_WIDTH = 36;

/**
 * The "cards" answer layout (BJ-463, BJ-466, BJ-475, owner mock-up 2026-12-14): one category at a
 * time on the screen's pastel, the round's letter large behind it, and a dot rail on the right
 * (gold = here, green ✓ = answered; tap to jump, hold and slide to peek). "⌄" goes on, and the
 * review list shows every answer with ✎ to go back to it. The caller keeps one input mounted and
 * only changes the category it is bound to, so the keyboard stays open; it wraps the screen in
 * `DeckSwipeArea` for the swipes and paints the screen with `deckColor`.
 */
export function CategoryDeck({
  labels,
  filled,
  answers,
  current,
  onSelect,
  letter,
  shake = 0,
  review,
  onReview,
  onFinish,
  busy = false,
  children,
}: CategoryDeckProps) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const reduced = useReducedMotion();
  // With the keyboard open there is little room left (BJ-487): the card starts at the top and
  // scrolls instead of spilling over the letter and the buttons, and "⌄"/review step aside
  // (the keyboard's "Nästa" and the screen's Klar do the same).
  const keyboard = useKeyboardVisible();
  const total = labels.length;
  const [anim] = useState(() => new Animated.Value(1));
  const [shakeX] = useState(() => new Animated.Value(0));
  const [from, setFrom] = useState({ current, direction: 1 });
  if (from.current !== current) setFrom({ current, direction: current > from.current ? 1 : -1 });

  useEffect(() => {
    // The new category slides in from the side it came from; only a fade with reduced motion.
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? motion.reduced.normal : motion.normal,
      useNativeDriver: true,
    }).start();
  }, [current, reduced, anim]);

  useEffect(() => {
    if (shake === 0 || reduced) return;
    const step = (x: number) =>
      Animated.timing(shakeX, { toValue: x, duration: 50, useNativeDriver: true });
    Animated.sequence([step(8), step(-8), step(6), step(-6), step(0)]).start();
  }, [shake, reduced, shakeX]);

  const translateY = reduced
    ? 0
    : anim.interpolate({ inputRange: [0, 1], outputRange: [from.direction * 32, 0] });
  const position = t('answering.deck.position', { n: current + 1, total });

  return (
    <View style={{ flex: 1 }}>
      <Text
        testID="deck-ghost"
        variant="display"
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={{
          position: 'absolute',
          top: 0,
          right: RAIL_WIDTH + spacing.sm,
          fontSize: 180,
          lineHeight: 190,
          opacity: 0.16,
        }}
      >
        {letter}
      </Text>
      <ScrollView
        testID="deck-scroll"
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: keyboard ? 'flex-start' : 'center',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          testID="deck-card"
          style={{
            paddingRight: RAIL_WIDTH + spacing.md,
            gap: spacing.xs,
            opacity: anim,
            transform: [{ translateY }],
          }}
        >
          <Text
            testID="deck-current"
            variant="h2"
            numberOfLines={keyboard ? 1 : 2}
            accessibilityRole="header"
            style={{ textTransform: 'uppercase', letterSpacing: 1.5 }}
          >
            {labels[current]}
          </Text>
          <Text testID="deck-position" variant="label" color="textMuted">
            {position}
          </Text>
          <Animated.View style={{ marginTop: spacing.sm, transform: [{ translateX: shakeX }] }}>
            {children}
          </Animated.View>
        </Animated.View>
      </ScrollView>
      <DotRail labels={labels} filled={filled} current={current} onSelect={onSelect} />
      {keyboard ? null : (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            gap: spacing.sm,
            paddingVertical: spacing.sm,
          }}
        >
          <Button
            testID="deck-down"
            variant="secondary"
            label={'⌄' /* i18n-ignore: glyph; the accessibility label names it */}
            accessibilityLabel={t('answering.deck.next')}
            disabled={current >= total - 1}
            onPress={() => onSelect(current + 1)}
            style={{ minWidth: 56 }}
          />
          <Button
            testID="deck-review"
            variant="secondary"
            label={t('answering.deck.review')}
            onPress={() => onReview(true)}
          />
        </View>
      )}
      {review ? (
        <ReviewList
          labels={labels}
          answers={answers}
          onEdit={(i) => {
            onReview(false);
            onSelect(i);
          }}
          onBack={() => onReview(false)}
          onFinish={onFinish}
          busy={busy}
          colorOf={(i) => deckColor(colors, i)}
        />
      ) : null}
    </View>
  );
}

interface DotRailProps {
  labels: readonly string[];
  filled: readonly boolean[];
  current: number;
  onSelect: (index: number) => void;
}

/**
 * The dot rail (BJ-475): one dot per category, gold and long for this one, green with ✓ when
 * answered. A tap jumps; holding (or sliding) shows the category under the finger and its state,
 * and letting go jumps there. Screen readers activate each dot as a button.
 */
function DotRail({ labels, filled, current, onSelect }: DotRailProps) {
  const t = useT();
  const { colors, spacing, radius, border } = useTheme();
  const ignoreSwipe = useContext(IgnoreSwipe);
  const total = labels.length;
  const [peek, setPeek] = useState<number | null>(null);
  const press = useRef<{ start: number; peek: number | null }>({ start: 0, peek: null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const slot = (e: GestureResponderEvent) =>
    Math.max(0, Math.min(total - 1, Math.floor(e.nativeEvent.locationY / RAIL_PITCH)));
  const show = (i: number | null) => {
    press.current.peek = i;
    setPeek(i);
  };
  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const stateLabel = (i: number) =>
    t(filled[i] ? 'answering.deck.filled' : 'answering.deck.empty', { category: labels[i] ?? '' });

  return (
    <View
      style={{
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: RAIL_WIDTH,
        justifyContent: 'center',
      }}
      pointerEvents="box-none"
    >
      <View
        testID="deck-rail"
        accessibilityLabel={t('answering.deck.menu')}
        onTouchStart={ignoreSwipe}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          const i = slot(e);
          press.current = { start: i, peek: null };
          stopTimer();
          timer.current = setTimeout(() => show(i), RAIL_HOLD_MS);
        }}
        onResponderMove={(e) => {
          const i = slot(e);
          if (press.current.peek !== null || i !== press.current.start) {
            stopTimer();
            show(i);
          }
        }}
        onResponderRelease={() => {
          stopTimer();
          const target = press.current.peek ?? press.current.start;
          show(null);
          if (target !== current) onSelect(target);
        }}
        onResponderTerminate={() => {
          stopTimer();
          show(null);
        }}
      >
        {labels.map((label, i) => {
          const here = i === current;
          const done = filled[i] === true;
          return (
            <View
              // The labels of one round never change order.
              key={i}
              testID={`deck-dot-${i}`}
              accessible
              accessibilityRole="button"
              accessibilityLabel={stateLabel(i)}
              accessibilityState={{ selected: here }}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={(e: AccessibilityActionEvent) => {
                if (e.nativeEvent.actionName === 'activate' && !here) onSelect(i);
              }}
              style={{ height: RAIL_PITCH, alignItems: 'center', justifyContent: 'center' }}
            >
              <View
                style={{
                  width: done && !here ? 22 : 10,
                  height: here ? 24 : done ? 22 : 10,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: here || peek === i ? border.thin : 0,
                  borderColor: colors.outline,
                  backgroundColor: here ? colors.accent : done ? colors.success : colors.textMuted,
                  opacity: here || done ? 1 : 0.55,
                }}
              >
                {done && !here ? (
                  <Text variant="caption" color="background" importantForAccessibility="no">
                    {'✓' /* i18n-ignore: glyph */}
                  </Text>
                ) : null}
              </View>
              {peek === i ? (
                <View
                  testID="deck-tip"
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    right: RAIL_WIDTH,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: spacing.xs,
                    borderRadius: radius.md,
                    borderWidth: border.thin,
                    borderColor: colors.outline,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Text variant="label" numberOfLines={1}>
                    {t(done ? 'answering.deck.tipDone' : 'answering.deck.tipOpen', {
                      category: label,
                    })}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface ReviewListProps {
  labels: readonly string[];
  answers: readonly string[];
  onEdit: (index: number) => void;
  onBack: () => void;
  onFinish?: () => void;
  busy: boolean;
  colorOf: (index: number) => string;
}

/** Every answer with ✎ back to its category (BJ-475); solo and daily send from here. */
function ReviewList({ labels, answers, onEdit, onBack, onFinish, busy, colorOf }: ReviewListProps) {
  const t = useT();
  const { colors, spacing, radius, border, size } = useTheme();
  return (
    <View
      testID="deck-review-list"
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: border.thick,
        borderColor: colors.outline,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <Text variant="h3" accessibilityRole="header">
        {t('answering.deck.reviewTitle')}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('answering.deck.reviewHint')}
      </Text>
      <View style={{ flex: 1, gap: spacing.xs }}>
        {labels.map((label, i) => {
          const answer = (answers[i] ?? '').trim();
          return (
            <View
              // The labels of one round never change order.
              key={i}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View
                style={{
                  width: 8,
                  alignSelf: 'stretch',
                  borderRadius: 4,
                  backgroundColor: colorOf(i),
                }}
              />
              <View style={{ flex: 1 }}>
                <Text variant="caption" color="textMuted" style={{ textTransform: 'uppercase' }}>
                  {label}
                </Text>
                <Text variant={answer ? 'bodyBold' : 'body'} color={answer ? 'text' : 'textMuted'}>
                  {answer || t('answering.deck.blank')}
                </Text>
              </View>
              <Pressable
                testID={`deck-edit-${i}`}
                accessibilityRole="button"
                accessibilityLabel={t('answering.deck.edit', { category: label })}
                onPress={() => onEdit(i)}
                style={{
                  minWidth: size.tap,
                  minHeight: size.tap,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: radius.md,
                  borderWidth: border.thin,
                  borderColor: colors.outline,
                }}
              >
                <Text importantForAccessibility="no">{'✎' /* i18n-ignore: glyph */}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {onFinish ? (
        <Button
          label={t('answering.deck.send')}
          onPress={onFinish}
          loading={busy}
          disabled={busy}
        />
      ) : null}
      <Button variant="link" label={t('answering.deck.back')} onPress={onBack} />
    </View>
  );
}
