import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { useAnswers } from '@/stores/answers';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { ME, NEWCOMER, OTHER, ROOM_ID, stateSnapshot, testPlayer } from '../../../test/room';
import { RoundResults } from './RoundResults';
import type { ResultAnswer, RoundResult } from './results';

const NOW = Date.parse('2026-12-01T18:05:00.000Z');
const GHOST = '11111111-2222-4333-8444-555555555555';

const answer = (userId: string, over: Partial<ResultAnswer>): ResultAnswer => ({
  userId,
  text: 'Örebro',
  valid: true,
  points: 10,
  reason: null,
  reports: 0,
  hostOverride: null,
  ...over,
});

const RESULT: RoundResult = {
  roundNumber: 2,
  letter: 'Ö',
  players: [
    { userId: OTHER, points: 55, total: 95, rank: 1, prevRank: 2 },
    { userId: ME, points: 40, total: 90, rank: 2, prevRank: 1 },
    { userId: NEWCOMER, points: 0, total: 70, rank: 3, prevRank: 3 },
    { userId: GHOST, points: 0, total: 0, rank: 4, prevRank: null },
  ],
  categories: [
    {
      index: 0,
      name: 'Stad',
      answers: [answer(ME, { points: 5 }), answer(OTHER, { points: 15, text: 'Östersund' })],
    },
    {
      index: 1,
      name: 'Land',
      answers: [
        answer(ME, { text: 'Österrike', points: 10 }),
        answer(OTHER, { text: '', valid: false, points: 0, reason: 'empty' }),
      ],
    },
    {
      index: 2,
      name: 'Djur',
      answers: [
        answer(ME, { text: 'Oxe', valid: false, points: 0, reason: 'wrong_letter' }),
        answer(OTHER, { text: 'Ölstad', valid: false, points: 0, reason: 'reported', reports: 2 }),
      ],
    },
    {
      index: 3,
      name: 'Glass',
      answers: [
        answer(ME, { text: '****', valid: false, points: 0, reason: 'profanity' }),
        answer(OTHER, { text: 'Ö', valid: false, points: 0, reason: 'host' }),
      ],
    },
    {
      index: 4,
      name: 'Yrke',
      answers: [answer(OTHER, { text: 'Örtagårdsmästare', points: 5, hostOverride: true })],
    },
  ],
};

function results(over: { isHost?: boolean; currentRound?: number } = {}) {
  const base = stateSnapshot('ROUND_RESULTS');
  return stateSnapshot('ROUND_RESULTS', {
    serverNow: new Date(NOW).toISOString(),
    room: {
      deadlineAt: new Date(NOW + 15_000).toISOString(),
      currentRound: over.currentRound ?? 2,
    },
    me: { isHost: over.isHost ?? true },
    players: [...base.players, testPlayer(NEWCOMER, 'Kim')],
    results: [RESULT],
  });
}

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => {
  jest.useRealTimers();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('RoundResults (BJ-190)', () => {
  it('lists rank, round points, total and rank change for every player', async () => {
    await render(<RoundResults snapshot={results()} clockOffsetMs={0} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5 – resultat' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Plats 1, Saga#2, 55 poäng denna omgång, 95 totalt, upp 1',
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Plats 2, Saga (du), 40 poäng denna omgång, 90 totalt, ner 1',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Plats 3, Kim, .*samma plats$/ })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Plats 4, Tidigare spelare, .*samma plats$/ }),
    ).toBeOnTheScreen();
    expect(screen.getByText('▲1')).toBeOnTheScreen();
    expect(screen.getByText('▼1')).toBeOnTheScreen();
    expect(screen.queryByText(/Pro|Butik|Köp/)).toBeNull();
  });

  it('opens the per-category detail with validity as icon + text', async () => {
    await render(<RoundResults snapshot={results()} clockOffsetMs={0} />);
    await fireEvent.press(screen.getByRole('button', { name: /^Plats 2, Saga \(du\)/ }));
    const sheet = within(screen.getByTestId('result-detail'));
    expect(sheet.getByText('Saga – omgång 2 · +40 p')).toBeOnTheScreen();
    // ✓ Känt ord from the bundled word lists (BJ-211); not for a wrong letter or a custom category.
    expect(sheet.getByLabelText('Stad, Örebro, ✓ 5 p delat, känt ord')).toBeOnTheScreen();
    expect(sheet.getByLabelText('Land, Österrike, ✓ 10 p unikt, känt ord')).toBeOnTheScreen();
    expect(sheet.getAllByText('Känt ord')).toHaveLength(2);
    expect(sheet.getByLabelText('Djur, Oxe, ✕ 0 p fel bokstav')).toBeOnTheScreen();
    expect(sheet.getByLabelText('Glass, ****, ✕ 0 p dolt ord')).toBeOnTheScreen();
    expect(sheet.getByLabelText('Yrke, –, ✕ 0 p tomt')).toBeOnTheScreen();
    // BJ-485: my own missed categories with a word list get words to look up.
    expect(sheet.getAllByTestId('example-words').length).toBeGreaterThan(0);
    await fireEvent.press(sheet.getByRole('button', { name: 'Stäng' }));
    expect(screen.queryByTestId('result-detail')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /^Plats 1, Saga#2/ }));
    const other = within(screen.getByTestId('result-detail'));
    expect(other.getByLabelText('Stad, Östersund, ✓ 15 p ensam kvar, känt ord')).toBeOnTheScreen();
    expect(other.getByLabelText('Land, –, ✕ 0 p tomt')).toBeOnTheScreen();
    // Not in another player's detail.
    expect(other.queryByTestId('example-words')).toBeNull();
    expect(other.getByLabelText('Djur, Ölstad, ✕ 0 p rapporterad 2/3')).toBeOnTheScreen();
    expect(other.getByLabelText('Glass, Ö, ✕ 0 p Värden underkände')).toBeOnTheScreen();
    expect(other.getByLabelText('Yrke, Örtagårdsmästare, ✓ 5 p Värden godkände')).toBeOnTheScreen();
  });

  it('reports another player from the detail with their answers as snapshot (BJ-231)', async () => {
    const fake = fakeSupabase({ report_player: () => ({ ok: true }) });
    await render(<RoundResults snapshot={results()} clockOffsetMs={0} />);
    await fireEvent.press(screen.getByRole('button', { name: /^Plats 2, Saga \(du\)/ }));
    expect(screen.queryByRole('button', { name: /^Rapportera/ })).toBeNull();
    await fireEvent.press(
      within(screen.getByTestId('result-detail')).getByRole('button', { name: 'Stäng' }),
    );

    await fireEvent.press(screen.getByRole('button', { name: /^Plats 1, Saga#2/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Rapportera Saga#2' }));
    expect(screen.queryByTestId('result-detail')).toBeNull();
    const sheet = within(screen.getByTestId('report-sheet'));
    await fireEvent.press(sheet.getByRole('radio', { name: 'Svar' }));
    await fireEvent.press(sheet.getByRole('button', { name: 'Skicka' }));
    expect(fake.rpc).toHaveBeenCalledWith('report_player', {
      p: {
        targetId: OTHER,
        roomId: ROOM_ID,
        reason: 'answers',
        snapshot:
          'nickname: Saga#2\nanswers: Stad: Östersund | Land: – | Djur: Ölstad | Glass: Ö | Yrke: Örtagårdsmästare',
      },
    });
  });

  it('says when a player sent no answers', async () => {
    await render(<RoundResults snapshot={results()} clockOffsetMs={0} />);
    await fireEvent.press(screen.getByRole('button', { name: /^Plats 3, Kim/ }));
    expect(screen.getByText('Inga svar kom fram den här omgången.')).toBeOnTheScreen();
  });

  it('lets the host continue (and toasts a failure)', async () => {
    let fail = true;
    const next = stateSnapshot('LETTER_REVEAL', { room: { stateVersion: 30 } });
    const fake = fakeSupabase({
      advance_room: () => {
        if (fail) throw rpcFailure('wrong_state');
        return next;
      },
    });
    await render(<RoundResults snapshot={results()} clockOffsetMs={0} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa omgång' }));
    expect(useToasts.getState().current?.text).toBe('Spelet har redan gått vidare.');
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa omgång' }));
    expect(fake.rpc).toHaveBeenLastCalledWith('advance_room', {
      p: { roomId: ROOM_ID, expectedVersion: 12 },
    });
    expect(useRoom.getState().data?.snapshot.room.state).toBe('LETTER_REVEAL');
  });

  it('labels the last round "Till slutresultatet"', async () => {
    await render(<RoundResults snapshot={results({ currentRound: 5 })} clockOffsetMs={0} />);
    expect(screen.getByRole('button', { name: 'Till slutresultatet' })).toBeOnTheScreen();
  });

  it('shows guests the countdown to the next round', async () => {
    await render(<RoundResults snapshot={results({ isHost: false })} clockOffsetMs={0} />);
    expect(screen.getByText('Nästa omgång om 15 s…')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Nästa omgång om 10 s…')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Nästa omgång' })).toBeNull();
  });

  it('copes without results or deadline', async () => {
    const empty = stateSnapshot('ROUND_RESULTS', {
      results: null,
      me: { isHost: false },
      room: { deadlineAt: null },
    });
    await render(<RoundResults snapshot={empty} clockOffsetMs={0} />);
    expect(screen.getByText('Väntar på värden…')).toBeOnTheScreen();
    const noRound = stateSnapshot('ROUND_RESULTS', { results: [], round: null });
    await render(<RoundResults snapshot={noRound} clockOffsetMs={0} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5 – resultat' })).toBeOnTheScreen();
  });
});

describe('lost submission (BJ-374, APP-3)', () => {
  it('says when my answers could not be sent', async () => {
    const snap = results();
    useAnswers.setState({ roomId: ROOM_ID, roundId: snap.round?.id ?? null, status: 'failed' });
    await render(<RoundResults snapshot={snap} clockOffsetMs={0} />);
    expect(
      screen.getByText('Dina svar kunde inte skickas (ingen anslutning) och räknas inte.'),
    ).toBeOnTheScreen();
  });
});
