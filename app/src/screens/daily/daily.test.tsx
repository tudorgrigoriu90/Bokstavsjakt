import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

import { analytics } from '@/analytics';
import type { DailyChallenge, DailyResult } from '@/api/daily';
import { useToasts } from '@/components/Toast';
import { useDailyDraft } from '@/stores/dailyDraft';
import { useDailyStatus } from '@/stores/dailyStatus';
import { PROGRESS_DEFAULTS, useProgress } from '@/stores/progress';
import { makeT } from '@/i18n';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { DailyResults, summaryText } from './DailyResults';
import { DailyScreen, type DailyScreenProps } from './DailyScreen';

const TODAY = '2026-12-01'; // a Tuesday
const NOW = Date.parse('2026-12-01T10:00:00Z'); // 11:00 in Stockholm
const cat = (id: string, name: string) => ({ id, name, custom: false, dict: null });
const CHALLENGE: DailyChallenge = {
  date: TODAY,
  letter: 'R',
  categories: [
    cat('klassiker.stad', 'Stad'),
    cat('klassiker.land', 'Land'),
    cat('klassiker.djur', 'Djur'),
  ],
  played: false,
};
const RESULT: DailyResult = {
  date: TODAY,
  letter: 'R',
  answers: [
    { text: 'Rättvik', valid: true, points: 10 },
    { text: 'Rumänien', valid: true, points: 4 },
    { text: 'Rxq', valid: false, points: 0 },
  ],
  total: 14,
  rank: 12,
  players: 340,
  streak: 5,
  final: true,
};
/** What submit_daily answers during the day: intermediate total and rank, no points per answer (BJ-415). */
const PENDING: DailyResult = {
  ...RESULT,
  answers: RESULT.answers.map((a) => ({ ...a, points: 0 })),
  final: false,
};

let clock: number;
const now = () => clock;
let submitted: unknown[];
let started: unknown[];
let trackSpy: jest.SpyInstance;

function serve(overrides: Record<string, (p: unknown) => unknown> = {}) {
  fakeSupabase({
    get_daily: (p) => {
      started.push(p);
      return CHALLENGE;
    },
    submit_daily: (p) => {
      submitted.push(p);
      return PENDING;
    },
    ...overrides,
  });
}

beforeEach(() => {
  useProgress.setState(PROGRESS_DEFAULTS);
  clock = NOW;
  submitted = [];
  started = [];
  serve();
  useDailyDraft.setState({ draft: null });
  useDailyStatus.setState({
    byLang: { sv: { lastPlayedDate: null, streak: 0 }, ro: { lastPlayedDate: null, streak: 0 } },
  });
  trackSpy = jest.spyOn(analytics, 'track');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  resetStores();
  useToasts.setState({ current: null });
});

function renderDaily(overrides: Partial<DailyScreenProps> = {}) {
  const props: DailyScreenProps = { onBack: jest.fn(), now, ...overrides };
  return { props, done: render(<DailyScreen {...props} />) };
}

async function play(answers: string[]) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Starta' }));
  for (const [i, a] of answers.entries()) {
    const name = CHALLENGE.categories[i]?.name ?? '';
    await fireEvent.changeText(screen.getByLabelText(`${name}, svar ${i + 1} av 3`), a);
  }
}

describe('DailyScreen', () => {
  it('intro: date, letter, the rules and my streak', async () => {
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: '2026-11-30', streak: 4 },
        ro: { lastPlayedDate: null, streak: 0 },
      },
    });
    await renderDaily().done;
    expect(await screen.findByText('tisdag 1 december')).toBeOnTheScreen();
    expect(screen.getByLabelText('Bokstaven R')).toBeOnTheScreen();
    expect(
      screen.getByText('Samma bokstav och 3 kategorier för alla i Sverige 🇸🇪. Ett försök per dag.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Ovanliga svar ger mest poäng.')).toBeOnTheScreen();
    expect(screen.getByText('🔥 Svit: 4 dagar')).toBeOnTheScreen();
  });

  it('plays 90 s, persists answers, submits once and shows the provisional result', async () => {
    await renderDaily().done;
    await play(['Rättvik', 'Rumänien']);
    expect(trackSpy).toHaveBeenCalledWith('daily_started', {});
    expect(screen.getByText('1:30')).toBeOnTheScreen();
    const draft = useDailyDraft.getState().draft;
    expect(draft).toMatchObject({ date: TODAY, answers: ['Rättvik', 'Rumänien', ''] });

    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    expect(submitted).toEqual([
      {
        date: TODAY,
        answers: ['Rättvik', 'Rumänien', ''],
        idempotencyKey: draft?.idempotencyKey,
        lang: 'sv',
      },
    ]);
    // Pressing Start told the server when the 90 s began (BJ-405).
    expect(started).toContainEqual({ lang: 'sv', start: true });
    // During the day only validity shows; points and rank come at midnight (BJ-405).
    expect(await screen.findByText('R · 14 p · plats 12 just nu')).toBeOnTheScreen();
    expect(screen.getByLabelText('Stad, Rättvik, giltigt')).toBeOnTheScreen();
    expect(screen.getByLabelText('Djur, Rxq, ogiltigt, okänt ord')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Ställningen är preliminär. Poängen per svar och slutlistan kommer vid midnatt.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('🔥 Svit: 5 dagar')).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft).toBeNull();
    expect(useDailyStatus.getState().byLang.sv).toMatchObject({ lastPlayedDate: TODAY, streak: 5 });
    expect(trackSpy).toHaveBeenCalledWith('daily_completed', { points: 14 });
    expect(useProgress.getState().gamesFinished).toBe(1);
    // BJ-485: the missed animal gets words to look up; the two right answers do not.
    expect(screen.getAllByTestId('example-words')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /^Sök R.* på Google/ }).length).toBeGreaterThan(0);
  });

  it('submits automatically when the 90 s run out', async () => {
    jest.useFakeTimers();
    await renderDaily().done;
    await play(['Rom']);
    clock += 91_000;
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({ answers: ['Rom', '', ''] });
  });

  it('opening it again the same day shows the result, not a new attempt', async () => {
    serve({ get_daily: () => ({ ...CHALLENGE, played: true, result: RESULT }) });
    await renderDaily().done;
    expect(
      await screen.findByText('Du har spelat idag. Ny utmaning vid midnatt!'),
    ).toBeOnTheScreen();
    expect(screen.getByText('R · 14 p · plats 12')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Starta' })).toBeNull();
    expect(useDailyStatus.getState().byLang.sv).toMatchObject({ lastPlayedDate: TODAY, streak: 5 });
    // Seeing an earlier result is not a new game.
    expect(useProgress.getState().gamesFinished).toBe(0);
  });

  it('a result from an earlier day is final and shows no rank when unranked', async () => {
    const old = { ...RESULT, date: '2026-11-30', rank: null };
    serve({ get_daily: () => ({ ...CHALLENGE, played: true, result: old }) });
    await renderDaily().done;
    expect(await screen.findByText('R · 14 p')).toBeOnTheScreen();
    expect(screen.getByLabelText('Stad, Rättvik, giltigt, 10 poäng, sällsynt')).toBeOnTheScreen();
    expect(screen.getByLabelText('Land, Rumänien, giltigt, 4 poäng, vanligt')).toBeOnTheScreen();
    expect(screen.getByLabelText('Djur, Rxq, ogiltigt, 0 poäng, okänt ord')).toBeOnTheScreen();
    expect(screen.queryByText(/kommer vid midnatt/)).toBeNull();
  });

  it('resumes a started attempt with its answers and clock', async () => {
    useDailyDraft.setState({
      draft: { date: TODAY, answers: ['Rom', '', ''], idempotencyKey: 'k', deadline: NOW + 30_000 },
    });
    await renderDaily().done;
    expect(await screen.findByDisplayValue('Rom')).toBeOnTheScreen();
    expect(screen.getByText('0:30')).toBeOnTheScreen();
  });

  it('an attempt started earlier and run out says so instead of offering Start (BJ-472)', async () => {
    serve({
      get_daily: () => ({ ...CHALLENGE, startedAt: '2026-12-01T08:00:00Z', secondsLeft: 0 }),
    });
    await renderDaily().done;
    expect(
      await screen.findByText(
        'Du har redan börjat dagens utmaning och tiden tog slut. Kom tillbaka i morgon för en ny bokstav.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Starta' })).toBeNull();
    expect(screen.getByLabelText('Bokstaven R')).toBeOnTheScreen();
  });

  it('an attempt started on another phone resumes with the time the server has left (BJ-472)', async () => {
    serve({
      get_daily: () => ({ ...CHALLENGE, startedAt: '2026-12-01T09:59:40Z', secondsLeft: 50 }),
    });
    await renderDaily().done;
    expect(await screen.findByText('0:50')).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft).toMatchObject({ date: TODAY, deadline: NOW + 50_000 });
  });

  it('Start takes the time the server has left (BJ-472)', async () => {
    serve({
      get_daily: (p) => {
        started.push(p);
        return (p as { start?: boolean }).start
          ? { ...CHALLENGE, startedAt: '2026-12-01T09:59:58Z', secondsLeft: 88 }
          : CHALLENGE;
      },
    });
    await renderDaily().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Starta' }));
    expect(await screen.findByText('1:28')).toBeOnTheScreen();
  });

  it('Start on a day already run out says so (BJ-472)', async () => {
    serve({
      get_daily: (p) =>
        (p as { start?: boolean }).start
          ? { ...CHALLENGE, startedAt: '2026-12-01T08:00:00Z', secondsLeft: 0 }
          : CHALLENGE,
    });
    await renderDaily().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Starta' }));
    expect(
      await screen.findByText(
        'Du har redan börjat dagens utmaning och tiden tog slut. Kom tillbaka i morgon för en ny bokstav.',
      ),
    ).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft).toBeNull();
  });

  it('a draft from another day is dropped', async () => {
    useDailyDraft.setState({
      draft: { date: '2026-11-30', answers: ['x'], idempotencyKey: 'k', deadline: NOW },
    });
    await renderDaily().done;
    expect(await screen.findByRole('button', { name: 'Starta' })).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft).toBeNull();
  });

  it('offline: answers stay on the phone and the retry reuses the idempotency key', async () => {
    let online = false;
    serve({
      submit_daily: (p) => {
        submitted.push(p);
        if (!online) throw new Error('Network request failed');
        return RESULT;
      },
    });
    await renderDaily().done;
    await play(['Rättvik']);
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    expect(
      await screen.findByText('Svaren är sparade på telefonen. Försök igen när du är online.'),
    ).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft?.answers).toEqual(['Rättvik', '', '']);
    online = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('R · 14 p · plats 12')).toBeOnTheScreen();
    const [a, b] = submitted as { idempotencyKey: string }[];
    expect(b?.idempotencyKey).toBe(a?.idempotencyKey);
  });

  it('already_played on submit shows the stored result', async () => {
    let played = false;
    serve({
      get_daily: () => (played ? { ...CHALLENGE, played: true, result: RESULT } : CHALLENGE),
      submit_daily: () => {
        played = true;
        throw rpcFailure('already_played');
      },
    });
    await renderDaily().done;
    await play(['R']);
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    expect(await screen.findByText('R · 14 p · plats 12')).toBeOnTheScreen();
  });

  it('wrong_day (played across midnight) explains and loads the new challenge', async () => {
    serve({
      submit_daily: () => {
        throw rpcFailure('wrong_day');
      },
    });
    await renderDaily().done;
    await play(['R']);
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe(
        'En ny dag har börjat. Hämtar dagens utmaning…',
      ),
    );
    expect(useDailyDraft.getState().draft).toBeNull();
    expect(await screen.findByRole('button', { name: 'Starta' })).toBeOnTheScreen();
  });

  it('shows a retry state when the challenge cannot load', async () => {
    let fail = true;
    serve({
      get_daily: () => {
        if (fail) throw rpcFailure('rate_limited');
        return CHALLENGE;
      },
    });
    await renderDaily().done;
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('button', { name: 'Starta' })).toBeOnTheScreen();
  });

  it('shares a text with the score and streak, and opens the leaderboard', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    serve({ get_daily: () => ({ ...CHALLENGE, played: true, result: RESULT }) });
    const onOpenLeaderboard = jest.fn();
    await renderDaily({ onOpenLeaderboard }).done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Dela' }));
    expect(share).toHaveBeenCalledWith({
      message: 'Kubi · Dagens utmaning 2026-12-01\nR · 14 p · plats 12 av 340\n🔥 5 dagar i rad',
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Topplista' }));
    expect(onOpenLeaderboard).toHaveBeenCalled();
  });

  it('shares only the valid count before the day is final', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    serve({ get_daily: () => ({ ...CHALLENGE, played: true, result: PENDING }) });
    await renderDaily().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Dela' }));
    expect(share).toHaveBeenCalledWith({
      message: 'Kubi · Dagens utmaning 2026-12-01\nR · 14 p · plats 12 just nu\n🔥 5 dagar i rad',
    });
  });

  it('Start stays on the intro when the server cannot record it', async () => {
    serve({
      get_daily: (p) => {
        if ((p as { start?: boolean }).start) throw rpcFailure('network');
        return CHALLENGE;
      },
    });
    await renderDaily().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Starta' }));
    expect(screen.getByRole('button', { name: 'Starta' })).toBeOnTheScreen();
    expect(useDailyDraft.getState().draft).toBeNull();
    expect(useToasts.getState().current).not.toBeNull();
  });

  it('too_late (sent after the time ran out) explains and shows the day again', async () => {
    serve({
      submit_daily: () => {
        throw rpcFailure('too_late');
      },
    });
    await renderDaily().done;
    await play(['Rom']);
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe(
        'Tiden tog slut innan svaren kom fram. Försök igen i morgon.',
      ),
    );
    expect(useDailyDraft.getState().draft).toBeNull();
  });

  it('back from the intro and from play leaves; the draft survives', async () => {
    const { props, done } = renderDaily();
    await done;
    await play(['Rom']);
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(useDailyDraft.getState().draft?.answers[0]).toBe('Rom');
  });
});

describe('summaryText', () => {
  it('without an intermediate rank, counts the valid answers (BJ-415)', () => {
    expect(summaryText(makeT('sv'), { ...PENDING, rank: null })).toBe('R · 2 av 3 giltiga');
  });
});

describe('DailyResults rows', () => {
  it('labels 7-point, empty and unknown answers, without streak or leaderboard', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({
      action: 'sharedAction',
      activityType: undefined,
    });
    await render(
      <DailyResults
        result={{
          ...RESULT,
          rank: null,
          streak: 0,
          answers: [
            { text: 'Ren', valid: true, points: 7 },
            { text: '', valid: false, points: 0 },
          ],
          total: 7,
        }}
        categories={['Djur']}
        alreadyPlayed={false}
        onBack={jest.fn()}
      />,
    );
    expect(screen.getByLabelText('Djur, Ren, giltigt, 7 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText(', (tomt), ogiltigt, 0 poäng')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Topplista' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Dela' }));
    expect(share).toHaveBeenCalledWith({
      message: 'Kubi · Dagens utmaning 2026-12-01\nR · 7 p',
    });
  });
});

describe('dailyDraft', () => {
  it('keeps the attempt already started for the same day and ignores answers without one', () => {
    const first = useDailyDraft.getState().start(TODAY, 3, NOW);
    expect(useDailyDraft.getState().start(TODAY, 3, NOW + 5000)).toBe(first);
    expect(first.deadline).toBe(NOW + 90_000);
    useDailyDraft.getState().clear();
    useDailyDraft.getState().setAnswers(['x']);
    expect(useDailyDraft.getState().draft).toBeNull();
  });
});

describe('DailyScreen in English', () => {
  it('formats the date in English and handles categories without ids', async () => {
    useSettings.setState({ language: 'en' });
    serve({
      get_daily: () => ({
        ...CHALLENGE,
        categories: CHALLENGE.categories.map((c) => ({ ...c, id: null })),
      }),
    });
    await renderDaily().done;
    expect(await screen.findByText('Tuesday 1 December')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByLabelText('Stad, answer 1 of 3')).toBeOnTheScreen();
  });

  it("plays the game country's challenge and keeps its own streak and draft (BJ-358)", async () => {
    useSettings.setState({ gameLanguage: 'ro' });
    const asked: unknown[] = [];
    serve({
      get_daily: (p) => {
        asked.push(p);
        return { ...CHALLENGE, letter: 'S' };
      },
    });
    // A Swedish draft of today stays for the Swedish challenge.
    useDailyDraft.getState().start(TODAY, 3, NOW, 'sv');
    const swedish = useDailyDraft.getState().draft;
    await renderDaily().done;
    expect(
      await screen.findByText(
        'Samma bokstav och 3 kategorier för alla i Rumänien 🇷🇴. Ett försök per dag.',
      ),
    ).toBeOnTheScreen();
    expect(asked).toEqual([{ lang: 'ro' }]);
    expect(useDailyDraft.getState().draft).toBe(swedish);
    await fireEvent.press(screen.getByRole('button', { name: 'Starta' }));
    // Ștefan starts with S in Romania: no wrong-letter hint.
    await fireEvent.changeText(screen.getByLabelText('Stad, svar 1 av 3'), 'Ștefănești');
    expect(screen.queryByText(/Börjar inte på S/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Land, svar 2 av 3'), 'Belgia');
    expect(screen.getByText(/Börjar inte på S/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka in' }));
    expect(submitted).toEqual([expect.objectContaining({ lang: 'ro' })]);
    await screen.findByText('R · 14 p · plats 12 just nu');
    expect(useDailyStatus.getState().byLang).toEqual({
      sv: { lastPlayedDate: null, streak: 0 },
      ro: { lastPlayedDate: TODAY, streak: 5 },
    });
  });

  it("drops a stale draft of the country but shows today's result", async () => {
    serve({ get_daily: () => ({ ...CHALLENGE, played: true, result: RESULT }) });
    useDailyDraft.getState().start('2026-11-30', 3, NOW, 'sv');
    await renderDaily().done;
    await screen.findByText('Du har spelat idag. Ny utmaning vid midnatt!');
    expect(useDailyDraft.getState().draft).toBeNull();
  });
});
