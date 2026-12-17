import { startsWithLetter, typedInOtherScript, type RoomLanguage } from '@bokstavsjakt/game-core';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { View, type TextInput } from 'react-native';

import { Button } from '@/components/Button';
import { LetterTile } from '@/components/LetterTile';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { useT } from '@/i18n';
import { haptic } from '@/lib/feedback';
import { nextEmptyIndex } from '@/lib/nextEmpty';
import { useKeyboardVisible } from '@/lib/useKeyboardVisible';
import { CategoryDeck, DeckSwipeArea, deckColor } from '@/screens/round/CategoryDeck';
import { NextFieldButton } from '@/screens/round/NextFieldButton';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

export interface AnswerField {
  key: string;
  label: string;
}

export interface TimedAnswerScreenProps {
  title: string;
  finishLabel: string;
  letter: string;
  /** The game's language, for the soft wrong-letter hint (OQ-69). */
  lang?: RoomLanguage;
  fields: readonly AnswerField[];
  /** Total time, for the bar. */
  seconds: number;
  /** Absolute end (ms); defaults to now + seconds. Lets a resumed daily keep its clock. */
  deadline?: number;
  initialAnswers?: readonly string[];
  /** Every change, e.g. to persist a draft. */
  onChangeAnswers?: (answers: string[]) => void;
  onFinish: (answers: string[]) => void;
  onQuit: () => void;
  /** Disables "Klar" (e.g. while submitting). */
  busy?: boolean;
  timerTestID?: string;
  /** Injectable clock for tests. */
  now?: () => number;
}

const LOW_SECONDS = 10;

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * The 08 answering layout with a local timer and a finish button instead of STOPP (solo
 * practice, daily challenge). The last 10 s use color.timerLow and give one warning haptic.
 */
export function TimedAnswerScreen({
  title,
  finishLabel,
  letter,
  lang = DEFAULT_GAME_LANGUAGE,
  fields,
  seconds,
  deadline: givenDeadline,
  initialAnswers,
  onChangeAnswers,
  onFinish,
  onQuit,
  busy = false,
  timerTestID = 'answer-timer',
  now = Date.now,
}: TimedAnswerScreenProps) {
  const t = useT();
  const { colors, spacing, radius } = useTheme();
  const [answers, setAnswers] = useState<string[]>(() =>
    fields.map((_, i) => initialAnswers?.[i] ?? ''),
  );
  const [deadline] = useState(() => givenDeadline ?? now() + seconds * 1000);
  const remainingAt = (ms: number) => Math.max(0, Math.ceil((deadline - ms) / 1000));
  const [left, setLeft] = useState(() => remainingAt(now()));
  const answersRef = useRef(answers);
  const finished = useRef(false);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const focusedField = useRef<number | null>(null);
  const cards = useSettings((st) => st.answerLayout === 'cards');
  // The cards have little room with the keyboard open (BJ-487); the dot rail shows the count.
  const compact = useKeyboardVisible() && cards;
  const [current, setCurrent] = useState(0);
  const [review, setReview] = useState(false);
  const [shake, setShake] = useState(0);
  // The wrong-letter answer that already shook once: "Nästa" again moves on (FR-031 stays soft).
  const shaken = useRef<string | null>(null);
  const focusField = (i: number | null) => {
    if (i === null) return;
    if (cards) {
      // One input stays mounted (BJ-463): rebinding it keeps the keyboard open.
      focusedField.current = i;
      setCurrent(i);
      inputs.current[0]?.focus();
    } else inputs.current[i]?.focus();
  };
  const warned = useRef(false);
  const openReview = (open: boolean) => {
    if (open) inputs.current[0]?.blur();
    setReview(open);
  };
  /** Cards (BJ-475): a wrong first letter shakes once; then the next empty one, or the review. */
  const cardNext = (i: number) => {
    const value = answersRef.current[i] ?? '';
    const key = `${i}:${value}`;
    if (value.trim() !== '' && !startsWithLetter(value, letter, lang) && shaken.current !== key) {
      shaken.current = key;
      setShake((n) => n + 1);
      void haptic('warning');
      return;
    }
    const next = nextEmptyIndex(answersRef.current, i);
    if (next === null) openReview(true);
    else focusField(next);
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onFinish(answersRef.current);
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
      setLeft(remaining);
      if (remaining <= LOW_SECONDS && !warned.current) {
        warned.current = true;
        void haptic('warning');
      }
      if (remaining === 0) finishRef.current();
    }, 250);
    return () => clearInterval(id);
  }, [deadline, now]);

  const setAnswer = (i: number, value: string) => {
    const next = answersRef.current.map((a, j) => (j === i ? value : a));
    answersRef.current = next;
    setAnswers(next);
    onChangeAnswers?.(next);
  };

  const filled = answers.filter((a) => a.trim() !== '').length;
  const low = left <= LOW_SECONDS;
  const fraction = seconds > 0 ? Math.min(1, left / seconds) : 0;

  const renderField = (i: number, card: boolean) => {
    const field = fields[i];
    if (!field) return null;
    const value = answers[i] ?? '';
    const wrong = value.trim() !== '' && !startsWithLetter(value, letter, lang);
    const last = i === fields.length - 1 && !card;
    return (
      <TextField
        // In cards the one input keeps its identity while it moves between categories.
        key={card ? 'card' : field.key}
        label={card ? t('answering.deck.startsWith', { letter }) : field.label}
        autoFocus={card}
        large={card}
        accessibilityLabel={t('solo.fieldA11y', {
          category: field.label,
          index: i + 1,
          total: fields.length,
        })}
        value={value}
        onChangeText={(v) => setAnswer(i, v)}
        maxLength={40}
        error={
          wrong && typedInOtherScript(value, lang)
            ? t('answering.otherScript', { letter })
            : wrong
              ? t('solo.wrongLetter', { letter })
              : null
        }
        returnKeyType={last ? 'done' : 'next'}
        submitBehavior={card ? 'submit' : undefined}
        ref={(el) => {
          inputs.current[card ? 0 : i] = el;
        }}
        onFocus={() => {
          focusedField.current = i;
        }}
        onSubmitEditing={() => {
          if (!card) focusField(i + 1 < fields.length ? i + 1 : null);
          else cardNext(i);
        }}
      />
    );
  };

  return (
    <DeckSwipeArea enabled={cards} current={current} total={fields.length} onSelect={focusField}>
      <Screen
        scroll={!cards}
        background={cards ? deckColor(colors, current) : undefined}
        header={
          <TopBar
            title={title}
            onBack={onQuit}
            backLabel={t('a11y.back')}
            right={
              <Text
                variant="h2"
                color="onSecondary"
                accessibilityLabel={t('solo.timeLeftA11y', { seconds: left })}
              >
                {formatClock(left)}
              </Text>
            }
          />
        }
        footer={
          <>
            {compact ? null : (
              <Text testID="solo-filled" color="textMuted" center>
                {t('solo.filled', { count: filled, total: fields.length })}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {cards ? null : (
                // The cards move with "Nästa", swipes and the side menu (BJ-466).
                <NextFieldButton
                  disabled={busy || filled === fields.length}
                  onPress={() =>
                    focusField(nextEmptyIndex(answersRef.current, focusedField.current))
                  }
                />
              )}
              <Button
                label={finishLabel}
                // Cards: Klar shows every answer first; the list sends them (BJ-475).
                onPress={cards ? () => openReview(true) : finish}
                disabled={busy}
                loading={busy}
                style={{ flex: 1 }}
              />
            </View>
          </>
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <LetterTile letter={letter} accessibilityLabel={t('a11y.letterTile', { letter })} />
          <View
            testID={timerTestID}
            importantForAccessibility="no-hide-descendants"
            style={{
              flex: 1,
              height: 12,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.outline,
              backgroundColor: colors.surfaceAlt,
              overflow: 'hidden',
            }}
          >
            <View
              testID={`${timerTestID}-fill`}
              style={{
                width: `${Math.round(fraction * 100)}%`,
                height: '100%',
                backgroundColor: low ? colors.timerLow : colors.accent,
              }}
            />
          </View>
        </View>
        {cards ? (
          <CategoryDeck
            labels={fields.map((f) => f.label)}
            filled={answers.map((a) => a.trim() !== '')}
            answers={answers}
            current={current}
            onSelect={focusField}
            letter={letter}
            shake={shake}
            review={review}
            onReview={openReview}
            onFinish={finish}
            busy={busy}
          >
            {renderField(current, true)}
          </CategoryDeck>
        ) : (
          fields.map((_, i) => renderField(i, false))
        )}
      </Screen>
    </DeckSwipeArea>
  );
}
