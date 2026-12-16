import { getCategory } from '@bokstavsjakt/content';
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
import { errorMessage, localeOf, useLanguage, useT } from '@/i18n';
import { DAILY_SECONDS, isDraftFor, useDailyDraft, type DailyDraft } from '@/stores/dailyDraft';
import { dailyOf, useDailyStatus } from '@/stores/dailyStatus';
import { useProgress } from '@/stores/progress';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { COUNTRY_FLAGS, useCountryName } from '../country/country';
import { TimedAnswerScreen } from '../play/TimedAnswerScreen';
import { DailyResults } from './DailyResults';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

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
  | { name: 'expired'; challenge: DailyChallenge }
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
  const countryName = useCountryName();
  const language = useLanguage();
  const { spacing } = useTheme();
  // The game country of this visit (OQ-70); switching countries opens the other challenge.
  const [lang] = useState(() => useSettings.getState().gameLanguage);
  const streak = useDailyStatus((s) => dailyOf(s.byLang, lang).streak);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });

  const showResult = useCallback(
    (challenge: DailyChallenge, result: DailyResult, alreadyPlayed: boolean) => {
      useDailyStatus
        .getState()
        .setStatus(lang, { lastPlayedDate: result.date, streak: result.streak });
      if (!alreadyPlayed) useProgress.getState().finishGame();
      setPhase({ name: 'results', challenge, result, alreadyPlayed });
    },
    [lang],
  );

  /**
   * Plays an attempt the server has started, with the seconds it has left by its own clock, so a
   * phone clock that is off does not matter; none left means today's attempt is used (BJ-472).
   */
  const playOn = useCallback(
    (challenge: DailyChallenge, secondsLeft: number) => {
      if (secondsLeft <= 0) {
        setPhase({ name: 'expired', challenge });
        return;
      }
      const draft = useDailyDraft
        .getState()
        .start(
          challenge.date,
          challenge.categories.length,
          now() - (DAILY_SECONDS - secondsLeft) * 1000,
          lang,
        );
      setPhase({ name: 'play', challenge, draft, submitting: false });
    },
    [lang, now],
  );

  const load = useCallback(() => {
    getDaily(lang).then(
      (challenge) => {
        const draft = useDailyDraft.getState().draft;
        const mine = draft !== null && isDraftFor(draft, challenge.date, lang);
        // A stale or finished draft of this country goes; another country's stays.
        if (
          draft &&
          (draft.lang ?? DEFAULT_GAME_LANGUAGE) === lang &&
          (!mine || challenge.played)
        ) {
          useDailyDraft.getState().clear();
        }
        if (challenge.played && challenge.result) {
          showResult(challenge, challenge.result, true);
          return;
        }
        if (draft && mine) {
          setPhase({ name: 'play', challenge, draft, submitting: false });
        } else if (challenge.secondsLeft !== undefined) {
          // Started before, here or on another phone (BJ-472): resume it or say it is used.
          playOn(challenge, challenge.secondsLeft);
        } else {
          setPhase({ name: 'intro', challenge });
        }
      },
      (err: unknown) => setPhase({ name: 'error', code: toApiError(err).code }),
    );
  }, [showResult, playOn, lang]);
  useEffect(load, [load]);

  const reload = () => {
    setPhase({ name: 'loading' });
    load();
  };

  /** Start: the server records when the 90 s began (BJ-405), then the local clock runs. */
  const begin = async (challenge: DailyChallenge) => {
    let started: DailyChallenge;
    try {
      started = await getDaily(lang, true);
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
      return;
    }
    track('daily_started', {});
    playOn(challenge, started.secondsLeft ?? DAILY_SECONDS);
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
        lang,
      });
      useDailyDraft.getState().clear();
      track('daily_completed', { points: result.total });
      showResult(challenge, result, false);
    } catch (err) {
      const { code } = toApiError(err);
      if (code === 'already_played') {
        useDailyDraft.getState().clear();
        reload();
      } else if (code === 'too_late' || code === 'wrong_state') {
        useDailyDraft.getState().clear();
        showToast(t('daily.timeUp'), 'info');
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
        lang={lang}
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
        dicts={phase.challenge.categories.map(
          (c) => c.dict ?? (c.id ? getCategory(lang, c.id)?.dict : null) ?? null,
        )}
        lang={lang}
        alreadyPlayed={phase.alreadyPlayed}
        onBack={onBack}
        onOpenLeaderboard={onOpenLeaderboard}
      />
    );
  }

  const header = <TopBar title={t('daily.title')} onBack={onBack} backLabel={t('a11y.back')} />;

  if (phase.name === 'intro' || phase.name === 'expired') {
    const { challenge } = phase;
    const expired = phase.name === 'expired';
    const dateLabel = new Date(`${challenge.date}T12:00:00Z`).toLocaleDateString(
      localeOf(language),
      { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' },
    );
    return (
      <Screen
        header={header}
        footer={
          expired ? undefined : (
            <Button label={t('daily.start')} onPress={() => void begin(challenge)} />
          )
        }
      >
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Text color="textMuted">{dateLabel}</Text>
          <LetterTile
            letter={challenge.letter}
            size="xl"
            accessibilityLabel={t('a11y.letterTile', { letter: challenge.letter })}
          />
          {expired ? <Text center>{t('daily.expired')}</Text> : null}
          <Text center>
            {t('daily.intro', {
              count: challenge.categories.length,
              country: `${countryName(lang)} ${COUNTRY_FLAGS[lang]}`,
            })}
          </Text>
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
