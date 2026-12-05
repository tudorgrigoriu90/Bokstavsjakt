import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { track } from '@/analytics';
import { getDaily, submitDaily, type DailyChallenge, type DailyResult } from '@/api/daily';
import { toApiError, type ApiErrorCode } from '@/api/errors';
import { Button } from '@/components/Button';
import { LetterTile } from '@/components/LetterTile';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useLanguage, useT } from '@/i18n';
import { stockholmDate } from '@/lib/time';
import { DAILY_SECONDS, useDailyDraft, type DailyDraft } from '@/stores/dailyDraft';
import { useDailyStatus } from '@/stores/dailyStatus';
import { useTheme } from '@/theme/useTheme';

import { TimedAnswerScreen } from '../play/TimedAnswerScreen';
import { DailyResults } from './DailyResults';

export interface DailyScreenProps {
  onBack: () => void;
  /** "Topplista" (BJ-214); the button is hidden without it. */
  onOpenLeaderboard?: () => void;
  /** Injectable clock for tests. */
  now?: () => number;
}

type Phase =
  | { name: 'loading' }
  | { name: 'error'; code: ApiErrorCode }
  | { name: 'intro'; challenge: DailyChallenge }
  | { name: 'play'; challenge: DailyChallenge; draft: DailyDraft; submitting: boolean }
  | { name: 'unsent'; challenge: DailyChallenge }
  | { name: 'results'; challenge: DailyChallenge; result: DailyResult; alreadyPlayed: boolean };

/**
 * Dagens utmaning (FR-070–FR-073, docs/design/13): intro → 90 s play → results. One attempt per
 * day; the answers live in a persisted draft until the server has them, and a retry reuses the
 * idempotency key, so nothing is lost offline or across a restart.
 */
export function DailyScreen({ onBack, onOpenLeaderboard, now = Date.now }: DailyScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing } = useTheme();
  const streak = useDailyStatus((s) => s.streak);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });

  const showResult = useCallback(
    (challenge: DailyChallenge, result: DailyResult, alreadyPlayed: boolean) => {
      useDailyStatus.getState().setStatus({ lastPlayedDate: result.date, streak: result.streak });
      setPhase({ name: 'results', challenge, result, alreadyPlayed });
    },
    [],
  );

  const load = useCallback(() => {
    getDaily().then(
      (challenge) => {
        if (challenge.played && challenge.result) {
          useDailyDraft.getState().clear();
          showResult(challenge, challenge.result, true);
          return;
        }
        const draft = useDailyDraft.getState().draft;
        if (draft && draft.date !== challenge.date) useDailyDraft.getState().clear();
        if (draft?.date === challenge.date) {
          setPhase({ name: 'play', challenge, draft, submitting: false });
        } else {
          setPhase({ name: 'intro', challenge });
        }
      },
      (err: unknown) => setPhase({ name: 'error', code: toApiError(err).code }),
    );
  }, [showResult]);
  useEffect(load, [load]);

  const reload = () => {
    setPhase({ name: 'loading' });
    load();
  };

  const submit = async (challenge: DailyChallenge, answers?: string[]) => {
    if (answers) useDailyDraft.getState().setAnswers(answers);
    const draft = useDailyDraft.getState().draft;
    /* istanbul ignore next -- a submit always follows a started draft */
    if (!draft) return;
    setPhase({ name: 'play', challenge, draft, submitting: true });
    try {
      const result = await submitDaily({
        date: draft.date,
        answers: draft.answers,
        idempotencyKey: draft.idempotencyKey,
      });
      useDailyDraft.getState().clear();
      track('daily_completed', { points: result.total });
      showResult(challenge, result, false);
    } catch (err) {
      const { code } = toApiError(err);
      if (code === 'already_played') {
        useDailyDraft.getState().clear();
        reload();
      } else if (code === 'wrong_day') {
        useDailyDraft.getState().clear();
        showToast(errorMessage(t, code), 'info');
        reload();
      } else {
        setPhase({ name: 'unsent', challenge });
      }
    }
  };

  if (phase.name === 'play') {
    const { challenge, draft, submitting } = phase;
    return (
      <TimedAnswerScreen
        title={t('daily.title')}
        finishLabel={t('daily.submit')}
        letter={challenge.letter}
        fields={challenge.categories.map((c, i) => ({ key: c.id ?? `c${i}`, label: c.name }))}
        seconds={DAILY_SECONDS}
        deadline={draft.deadline}
        initialAnswers={draft.answers}
        onChangeAnswers={(answers) => useDailyDraft.getState().setAnswers(answers)}
        onFinish={(answers) => void submit(challenge, answers)}
        onQuit={onBack}
        busy={submitting}
        timerTestID="daily-timer"
        now={now}
      />
    );
  }

  if (phase.name === 'results') {
    return (
      <DailyResults
        result={phase.result}
        categories={phase.challenge.categories.map((c) => c.name)}
        provisional={phase.result.date === stockholmDate(new Date(now()))}
        alreadyPlayed={phase.alreadyPlayed}
        onBack={onBack}
        onOpenLeaderboard={onOpenLeaderboard}
      />
    );
  }

  const header = <TopBar title={t('daily.title')} onBack={onBack} backLabel={t('a11y.back')} />;

  if (phase.name === 'intro') {
    const { challenge } = phase;
    const dateLabel = new Date(`${challenge.date}T12:00:00Z`).toLocaleDateString(
      language === 'sv' ? 'sv-SE' : 'en-GB',
      { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Stockholm' },
    );
    return (
      <Screen
        header={header}
        footer={
          <Button
            label={t('daily.start')}
            onPress={() => {
              const draft = useDailyDraft
                .getState()
                .start(challenge.date, challenge.categories.length, now());
              track('daily_started', {});
              setPhase({ name: 'play', challenge, draft, submitting: false });
            }}
          />
        }
      >
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Text color="textMuted">{dateLabel}</Text>
          <LetterTile
            letter={challenge.letter}
            size="xl"
            accessibilityLabel={t('a11y.letterTile', { letter: challenge.letter })}
          />
          <Text center>{t('daily.intro', { count: challenge.categories.length })}</Text>
          <Text center>{t('daily.rarityHint')}</Text>
          {streak > 0 ? <Text center>{t('daily.streak', { count: streak })}</Text> : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {phase.name === 'loading' ? (
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityLiveRegion="polite">
            {phase.name === 'unsent' ? t('daily.unsent') : errorMessage(t, phase.code)}
          </Text>
          <Button
            variant="secondary"
            label={t('common.retry')}
            onPress={phase.name === 'unsent' ? () => void submit(phase.challenge) : reload}
          />
        </View>
      )}
    </Screen>
  );
}
