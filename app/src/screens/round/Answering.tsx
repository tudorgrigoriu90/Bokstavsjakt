import { canPressStop, startsWithLetter } from '@bokstavsjakt/game-core';
import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { View, type TextInput } from 'react-native';

import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { countryOf, diacriticsExamples, roomCountry } from '@/countries';
import { errorMessage, useT } from '@/i18n';
import { haptic } from '@/lib/feedback';
import { nextEmptyIndex } from '@/lib/nextEmpty';
import { filledCount, useAnswers } from '@/stores/answers';
import { useConnectivity } from '@/stores/connectivity';
import { useRoom } from '@/stores/room';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { AnswerField } from './AnswerField';
import { CategoryDeck, DeckSwipeArea, deckColor } from './CategoryDeck';
import { NextFieldButton } from './NextFieldButton';
import { GameHeader } from './GameHeader';

export interface AnsweringProps {
  snapshot: RoomSnapshot;
  clockOffsetMs: number;
  reconnecting?: boolean;
  /** False once the grace period is over (inputs become read-only). */
  editable?: boolean;
  /** Called after a successful STOPP press (BJ-175 sends the answers at once). */
  onStopped?: () => void;
}

type Input = ComponentRef<typeof TextInput>;

/**
 * Answering (docs/design/08, BJ-174): one input per category with "Nästa" auto-advance, the
 * countdown from the server deadline and the STOPP button per the room's rule.
 */
export function Answering({
  snapshot,
  clockOffsetMs,
  reconnecting = false,
  editable = true,
  onStopped,
}: AnsweringProps) {
  const round = snapshot.round;
  const roomId = snapshot.room.id;
  const roundId = round?.id ?? '';
  const categories = round?.categories ?? [];
  const total = categories.length;
  const start = useAnswers((s) => s.start);
  useEffect(() => {
    if (roundId) void start(roomId, roundId, total);
  }, [start, roomId, roundId, total]);

  const idle = useAnswers((s) => s.status === 'idle');
  // Sent while the round still runs: only leaving the app does that (BJ-366).
  const sentOnLeave = useAnswers((s) => s.status === 'sent') && snapshot.room.state === 'ANSWERING';
  const canEdit = editable && idle;
  const t = useT();
  const { colors } = useTheme();
  const lang = roomCountry(snapshot.room.settings.language);
  const roomLanguage = snapshot.room.settings.language;
  const diacritics = diacriticsExamples(countryOf(lang));
  const online = useConnectivity((s) => s.online);
  const inputs = useRef<(Input | null)[]>([]);
  const onNext = useCallback(
    (i: number) => {
      const next = inputs.current[i + 1];
      if (next) next.focus();
      else inputs.current[i]?.blur();
    },
    [inputs],
  );
  const focusedField = useRef<number | null>(null);
  const onFocusField = useCallback((i: number) => {
    focusedField.current = i;
  }, []);
  const cards = useSettings((s) => s.answerLayout === 'cards');
  // The card in view, per round: a new round starts at its first category.
  const [card, setCard] = useState({ roundId, index: 0 });
  const current = card.roundId === roundId ? card.index : 0;
  const cardInput = useRef<Input | null>(null);
  const setCardInput = useCallback((el: Input | null) => {
    cardInput.current = el;
  }, []);
  const selectCard = useCallback(
    (i: number) => {
      focusedField.current = i;
      setCard({ roundId, index: i });
      cardInput.current?.focus();
    },
    [roundId],
  );
  const [review, setReview] = useState(false);
  const openReview = useCallback((open: boolean) => {
    if (open) cardInput.current?.blur();
    setReview(open);
  }, []);
  const [shake, setShake] = useState(0);
  // The wrong-letter answer that already shook once: "Nästa" again moves on (FR-031 stays soft).
  const shaken = useRef<string | null>(null);
  const letter = round?.letter ?? '';
  // Cards (BJ-463, BJ-475): a wrong first letter shakes once; then "Nästa" goes to the next empty
  // category, and with all filled the review list opens.
  const onCardNext = useCallback(
    (i: number) => {
      const { answers } = useAnswers.getState();
      const value = answers[i] ?? '';
      const key = `${roundId}:${i}:${value}`;
      const wrong =
        value.trim() !== '' && !startsWithLetter(value, letter, roomCountry(roomLanguage));
      if (wrong && shaken.current !== key) {
        shaken.current = key;
        setShake((n) => n + 1);
        void haptic('warning');
        return;
      }
      const next = nextEmptyIndex(answers, i);
      if (next === null) openReview(true);
      else selectCard(next);
    },
    [selectCard, openReview, roundId, letter, roomLanguage],
  );
  const onNextField = useCallback(() => {
    const i = nextEmptyIndex(useAnswers.getState().answers, focusedField.current);
    if (i !== null) inputs.current[i]?.focus();
  }, []);
  const refs = useMemo(
    () =>
      Array.from({ length: total }, (_, i) => (el: Input | null) => {
        inputs.current[i] = el;
      }),
    [total],
  );
  const started = round?.startedAt ? Date.parse(round.startedAt) : NaN;
  const deadline = round?.deadlineAt ? Date.parse(round.deadlineAt) : NaN;
  const totalMs = Number.isNaN(started) || Number.isNaN(deadline) ? 0 : deadline - started;

  return (
    <DeckSwipeArea enabled={cards} current={current} total={total} onSelect={selectCard}>
      <Screen
        scroll={!cards}
        background={cards ? deckColor(colors, current) : undefined}
        header={
          <>
            <GameHeader
              title={t('answering.round', {
                number: round?.number ?? snapshot.room.currentRound,
                total: snapshot.room.totalRounds,
              })}
              letter={round?.letter ?? ''}
              deadlineAt={round?.deadlineAt}
              totalMs={totalMs}
              clockOffsetMs={clockOffsetMs}
              reconnecting={reconnecting}
              onLow={() => void haptic('warning')}
            />
            {online ? null : <Banner text={t('answering.offline')} testID="offline" />}
            {sentOnLeave ? (
              <Banner text={t('answering.sentOnLeave')} testID="sent-on-leave" />
            ) : null}
            {diacritics !== null ? (
              <Text variant="caption" color="textMuted" center testID="diacritics-hint">
                {t('country.diacritics', { examples: diacritics })}
              </Text>
            ) : null}
          </>
        }
        footer={
          <StopFooter
            snapshot={snapshot}
            total={total}
            disabled={!canEdit || snapshot.room.state !== 'ANSWERING'}
            onStopped={onStopped}
            // The cards move with "Nästa", swipes and the side menu (BJ-466).
            onNextField={cards ? undefined : onNextField}
          />
        }
      >
        {cards ? (
          <RoomDeck
            labels={categories.map((c) => c.name)}
            current={current}
            onSelect={selectCard}
            letter={letter}
            shake={shake}
            review={review && editable}
            onReview={openReview}
          >
            {total > 0 ? (
              <AnswerField
                card
                index={current}
                total={total}
                category={categories[current]?.name ?? ''}
                letter={round?.letter ?? ''}
                lang={lang}
                editable={canEdit}
                inputRef={setCardInput}
                onNext={onCardNext}
                onFocusField={onFocusField}
              />
            ) : null}
          </RoomDeck>
        ) : (
          categories.map((category, i) => (
            <AnswerField
              key={`${roundId}-${i}`}
              index={i}
              total={total}
              category={category.name}
              letter={round?.letter ?? ''}
              lang={lang}
              editable={canEdit}
              inputRef={refs[i] ?? null}
              onNext={onNext}
              onFocusField={onFocusField}
            />
          ))
        )}
      </Screen>
    </DeckSwipeArea>
  );
}

interface RoomDeckProps {
  labels: string[];
  current: number;
  onSelect: (index: number) => void;
  letter: string;
  shake: number;
  review: boolean;
  onReview: (open: boolean) => void;
  children: ReactNode;
}

/**
 * The deck with ticks from the answer store; re-renders when a field turns filled or empty, so
 * typing does not. The review list reads the answers when it opens (nothing is typed meanwhile);
 * a room ends with STOPP or the clock, so the list has no send button.
 */
function RoomDeck({ labels, review, children, ...rest }: RoomDeckProps) {
  const flags = useAnswers((s) => s.answers.map((a) => (a.trim() === '' ? '0' : '1')).join(''));
  const filled = labels.map((_, i) => flags[i] === '1');
  return (
    <CategoryDeck
      labels={labels}
      filled={filled}
      answers={review ? useAnswers.getState().answers : []}
      review={review}
      {...rest}
    >
      {children}
    </CategoryDeck>
  );
}

interface StopFooterProps {
  snapshot: RoomSnapshot;
  total: number;
  disabled: boolean;
  onStopped?: () => void;
  /** "Nästa fält" (BJ-451); absent in the cards layout. */
  onNextField?: () => void;
}

/** "6/8 ifyllda" + STOPP (or the time-only note). Re-renders on the filled count only. */
function StopFooter({ snapshot, total, disabled, onStopped, onNextField }: StopFooterProps) {
  const t = useT();
  const { spacing } = useTheme();
  const rule = snapshot.room.settings.stopRule;
  const filled = useAnswers((s) => filledCount(s.answers));
  const [busy, setBusy] = useState(false);
  const allowed = canPressStop(rule, filled, total);
  const hint =
    rule === 'all_filled'
      ? t('answering.stopNeedAll')
      : rule === 'any_filled'
        ? t('answering.stopNeedOne')
        : t('answering.stopNeedHalf', { count: Math.ceil(total / 2) });

  const press = async () => {
    const round = snapshot.round;
    // BJ-390: STOPP carries the sheet (same key as the follow-up submit, which is then a no-op).
    const { answers, idempotencyKey } = useAnswers.getState();
    if (!round || !idempotencyKey) return;
    setBusy(true);
    try {
      const next = await callRpc('press_stop', {
        roomId: snapshot.room.id,
        roundId: round.id,
        answers,
        idempotencyKey,
      });
      useRoom.getState().receiveSnapshot(next);
      void haptic('impact');
      onStopped?.();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      showToast(errorMessage(t, code), 'error');
    } finally {
      setBusy(false);
    }
  };

  const nextField = onNextField ? (
    <NextFieldButton disabled={disabled || filled === total} onPress={onNextField} />
  ) : null;

  return (
    <>
      <Text color="textMuted" center testID="filled">
        {t('answering.filled', { count: filled, total })}
      </Text>
      {rule === 'time_only' ? (
        <>
          <Text variant="caption" color="textMuted" center>
            {t('answering.timeOnly')}
          </Text>
          {nextField}
        </>
      ) : (
        <>
          {rule === 'any_filled' ? (
            <Text variant="caption" color="textMuted" center>
              {t('answering.firstDone')}
            </Text>
          ) : null}
          {allowed ? null : (
            <Text variant="caption" color="textMuted" center importantForAccessibility="no">
              {hint}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {nextField}
            <Button
              label={t('answering.stop')}
              onPress={() => void press()}
              disabled={!allowed || disabled}
              loading={busy}
              accessibilityHint={allowed ? undefined : hint}
              testID="stop"
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}
    </>
  );
}
