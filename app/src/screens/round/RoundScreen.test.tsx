import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { initRoom } from '@/realtime/roomReducer';
import { useAnswers } from '@/stores/answers';
import { useGameHistory } from '@/stores/gameHistory';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { stateSnapshot } from '../../../test/room';
import { RoundScreen } from './RoundScreen';
import { SUBMIT_MARGIN_MS } from './useAnswerSubmission';
import { phaseDeadline } from '@/realtime/phase';

import { ADVANCE_SLACK_MS } from './useAutoAdvance';

const NOW = Date.parse('2026-12-01T18:00:00.000Z');

function reveal(version = 12) {
  return stateSnapshot('LETTER_REVEAL', {
    serverNow: new Date(NOW).toISOString(),
    room: { stateVersion: version, deadlineAt: new Date(NOW + 3000).toISOString() },
  });
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => {
  jest.useRealTimers();
  useRoom.getState().leave();
  useAnswers.getState().reset();
  resetStores();
});

const ACK = { accepted: true, receivedAt: '2026-12-01T18:00:03.000Z' };
const submits = (rpc: jest.Mock) => rpc.mock.calls.filter(([n]) => n === 'submit_answers');

describe('phaseDeadline', () => {
  it('uses the grace end in COLLECTING and nothing in lobby / game over', () => {
    const graceUntil = '2026-12-01T18:00:05.000Z';
    expect(phaseDeadline(stateSnapshot('COLLECTING', { round: { graceUntil } }))).toBe(graceUntil);
    const noGrace = stateSnapshot('COLLECTING', { round: null, room: { deadlineAt: 'x' } });
    expect(phaseDeadline(noGrace)).toBe('x');
    expect(phaseDeadline(stateSnapshot('LOBBY'))).toBeNull();
    expect(phaseDeadline(stateSnapshot('GAME_OVER'))).toBeNull();
    expect(phaseDeadline(stateSnapshot('CLOSED'))).toBeNull();
    expect(phaseDeadline(reveal())).toBe(new Date(NOW + 3000).toISOString());
  });
});

describe('RoundScreen states', () => {
  it.each(['ANSWERING', 'COLLECTING'] as const)(
    'shows the answering screen in %s',
    async (state) => {
      fakeSupabase({});
      await render(<RoundScreen data={initRoom(stateSnapshot(state), NOW)} reconnecting />);
      expect(screen.getByLabelText('Stad, svar 1 av 4')).toBeOnTheScreen();
      expect(screen.getByText('Ansluter… Dina svar är sparade.')).toBeOnTheScreen();
    },
  );
});

describe('RoundScreen results and game over', () => {
  it('records each round result and shows results / game over', async () => {
    fakeSupabase({});
    const result = { roundNumber: 2, letter: 'Ö', players: [], categories: [] };
    await render(
      <RoundScreen data={initRoom(stateSnapshot('ROUND_RESULTS', { results: [result] }), NOW)} />,
    );
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5 – resultat' })).toBeOnTheScreen();
    expect(useGameHistory.getState().rounds).toEqual([result]);
    await render(<RoundScreen data={initRoom(stateSnapshot('GAME_OVER'), NOW)} />);
    expect(screen.getByRole('header', { name: 'Slutresultat' })).toBeOnTheScreen();
    useGameHistory.getState().reset();
  });
});

describe('RoundScreen auto-advance', () => {
  it('a guest waits a random 300–1500 ms after the host and skips if the room moved on', async () => {
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0.5); // 300 + 0.5 × 1200 = 900 ms
    const next = stateSnapshot('ANSWERING', { room: { stateVersion: 13 } });
    const fake = fakeSupabase({ advance_room: () => next });
    const guest = (v: number) =>
      initRoom(
        stateSnapshot('LETTER_REVEAL', {
          serverNow: new Date(NOW).toISOString(),
          room: { stateVersion: v, deadlineAt: new Date(NOW + 3000).toISOString() },
          me: { isHost: false },
        }),
        NOW,
      );
    const view = await render(<RoundScreen data={guest(12)} />);
    await advance(3000 + ADVANCE_SLACK_MS + 890);
    expect(fake.rpc).not.toHaveBeenCalled();
    await advance(20);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    // The host's transition arrives first: the guest's pending call is dropped.
    fake.rpc.mockClear();
    const later = guest(20);
    await view.rerender(<RoundScreen data={later} />); // deadline already passed: 1200 ms left
    await advance(1000);
    await view.rerender(
      <RoundScreen
        data={initRoom(stateSnapshot('ANSWERING', { room: { stateVersion: 21 } }), NOW)}
      />,
    );
    await advance(5000);
    expect(fake.rpc.mock.calls.filter(([n]) => n === 'advance_room')).toHaveLength(0);
    spy.mockRestore();
  });

  it('asks the server once the deadline has passed, then follows the new snapshot', async () => {
    const next = stateSnapshot('ANSWERING', { room: { stateVersion: 13 } });
    const fake = fakeSupabase({ advance_room: () => next });
    const data = initRoom(reveal(), NOW);
    await render(<RoundScreen data={data} />);
    expect(screen.getByTestId('reveal-letter')).toBeOnTheScreen();
    await advance(3000 + ADVANCE_SLACK_MS - 10);
    expect(fake.rpc).not.toHaveBeenCalled();
    await advance(20);
    expect(fake.rpc).toHaveBeenCalledWith('advance_room', {
      p: { roomId: data.snapshot.room.id, expectedVersion: 12 },
    });
    expect(useRoom.getState().data?.snapshot.room.state).toBe('ANSWERING');
    await advance(30_000);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });

  it('retries with backoff while the server says it is not due yet or fails', async () => {
    let calls = 0;
    const fake = fakeSupabase({
      advance_room: () => {
        calls += 1;
        if (calls === 1) return reveal();
        throw rpcFailure('rate_limited');
      },
    });
    const { unmount } = await render(<RoundScreen data={initRoom(reveal(), NOW)} />);
    await advance(3000 + ADVANCE_SLACK_MS);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    await advance(1000);
    expect(fake.rpc).toHaveBeenCalledTimes(2);
    await advance(2000);
    expect(fake.rpc).toHaveBeenCalledTimes(3);
    await unmount();
    await advance(60_000);
    expect(fake.rpc).toHaveBeenCalledTimes(3);
  });

  it('ignores an answer that arrives after unmount', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    const fake = fakeSupabase({ advance_room: () => new Promise((r) => (resolve = r)) });
    const { unmount } = await render(<RoundScreen data={initRoom(reveal(), NOW)} />);
    await advance(3000 + ADVANCE_SLACK_MS);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    await unmount();
    await act(async () => resolve(reveal(14)));
    expect(useRoom.getState().data).toBeNull();
  });

  it('ignores a failure that arrives after unmount', async () => {
    let reject: (e: unknown) => void = () => undefined;
    const fake = fakeSupabase({ advance_room: () => new Promise((_r, j) => (reject = j)) });
    const { unmount } = await render(<RoundScreen data={initRoom(reveal(), NOW)} />);
    await advance(3000 + ADVANCE_SLACK_MS);
    await unmount();
    await act(async () => reject(rpcFailure('network')));
    await advance(60_000);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });
});

describe('RoundScreen answer submission (BJ-175)', () => {
  const graceUntil = new Date(NOW + 3000).toISOString();

  it('submits once in COLLECTING just before the grace ends, then locks the fields', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    const collecting = stateSnapshot('COLLECTING', {
      serverNow: new Date(NOW).toISOString(),
      round: { graceUntil, stoppedBy: null },
    });
    await render(<RoundScreen data={initRoom(collecting, NOW)} />);
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Stad, svar 1 av 4'), 'Örebro');
    });
    await advance(3000 - SUBMIT_MARGIN_MS - 10);
    expect(submits(fake.rpc)).toHaveLength(0);
    await advance(20);
    expect(submits(fake.rpc)).toHaveLength(1);
    expect(submits(fake.rpc)[0]?.[1].p.answers).toEqual(['Örebro', '', '', '']);
    expect(useAnswers.getState().status).toBe('sent');
    expect(screen.getByLabelText('Stad, svar 1 av 4').props.editable).toBe(false);
  });

  it('falls back to deadline + 3 s without graceUntil', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    const collecting = stateSnapshot('COLLECTING', {
      serverNow: new Date(NOW).toISOString(),
      room: { deadlineAt: new Date(NOW).toISOString() },
      round: { graceUntil: null },
    });
    await render(<RoundScreen data={initRoom(collecting, NOW)} />);
    await advance(3000 - SUBMIT_MARGIN_MS + 10);
    expect(submits(fake.rpc)).toHaveLength(1);
  });

  it('submits at once when my STOPP was accepted', async () => {
    const after = stateSnapshot('COLLECTING', { room: { stateVersion: 13 } });
    const base = stateSnapshot('ANSWERING');
    const half = stateSnapshot('ANSWERING', {
      serverNow: new Date(NOW).toISOString(),
      room: { settings: { ...base.room.settings, stopRule: 'half_filled' } },
    });
    const fake = fakeSupabase({ press_stop: () => after, submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(half, NOW)} />);
    for (const n of [1, 2]) {
      await act(async () => {
        fireEvent.changeText(
          screen.getByLabelText(`${['Stad', 'Land'][n - 1]}, svar ${n} av 4`),
          'Ö',
        );
      });
    }
    await act(async () => {
      fireEvent.press(screen.getByTestId('stop'));
    });
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
  });

  it('submits a restored draft at once when the round already moved on', async () => {
    const fake = fakeSupabase({
      submit_answers: () => {
        throw rpcFailure('too_late');
      },
      get_review: () => ({ categoryIndex: 0, groups: [] }),
    });
    await render(<RoundScreen data={initRoom(stateSnapshot('VALIDATING'), NOW)} />);
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
    expect(useAnswers.getState().status).toBe('too_late');
  });

  it('marks the round sent when the server already has my answers', async () => {
    const fake = fakeSupabase({});
    const done = stateSnapshot('COLLECTING', { me: { submitted: true }, round: { graceUntil } });
    await render(<RoundScreen data={initRoom(done, NOW)} />);
    await advance(5000);
    expect(useAnswers.getState().status).toBe('sent');
    expect(submits(fake.rpc)).toHaveLength(0);
  });
});

describe('RoundScreen answers when the app leaves the foreground (BJ-366)', () => {
  const deadlineAt = new Date(NOW + 60_000).toISOString();
  const answering = () =>
    stateSnapshot('ANSWERING', {
      serverNow: new Date(NOW).toISOString(),
      room: { deadlineAt },
      round: { deadlineAt, graceUntil: null, stoppedBy: null },
    });
  const collecting = () =>
    stateSnapshot('COLLECTING', {
      serverNow: new Date(NOW).toISOString(),
      room: { stateVersion: 13 },
      round: { deadlineAt, graceUntil: new Date(NOW + 3000).toISOString(), stoppedBy: null },
    });

  let listeners: ((s: AppStateStatus) => void)[] = [];
  const remove = jest.fn();
  const appState = async (s: AppStateStatus) => {
    await act(async () => {
      for (const fn of listeners) fn(s);
    });
  };
  const type = async (text: string) => {
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Stad, svar 1 av 4'), text);
    });
  };

  beforeEach(() => {
    listeners = [];
    remove.mockClear();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      listeners.push(fn as (s: AppStateStatus) => void);
      return { remove };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('on a phone, sends what is written as soon as the app goes to the background', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    await type('Örebro');
    expect(screen.queryByTestId('sent-on-leave')).toBeNull();
    await appState('background');
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
    expect(submits(fake.rpc)[0]?.[1].p.answers).toEqual(['Örebro', '', '', '']);
    expect(useAnswers.getState().status).toBe('sent');
    // BJ-376: back in the app while the round runs, the sheet opens again; the next send uses a
    // new key and the server replaces the earlier answers.
    await appState('active');
    expect(screen.queryByTestId('sent-on-leave')).toBeNull();
    expect(screen.getByLabelText('Stad, svar 1 av 4').props.editable).toBe(true);
    await type('Oslo');
    await advance(70_000);
    expect(submits(fake.rpc)).toHaveLength(2);
    const [first, second] = submits(fake.rpc).map(([, a]) => a.p);
    expect(second?.answers).toEqual(['Oslo', '', '', '']);
    expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
  });

  it('stays locked when the server already marked the sheet as submitted and nothing was sent from here', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    const done = stateSnapshot('ANSWERING', {
      serverNow: new Date(NOW).toISOString(),
      room: { deadlineAt },
      round: { deadlineAt, graceUntil: null, stoppedBy: null },
      me: { submitted: true },
    });
    await render(<RoundScreen data={initRoom(done, NOW)} />);
    await appState('background');
    await appState('active');
    await advance(70_000);
    expect(submits(fake.rpc)).toHaveLength(0);
  });

  it('keeps an empty sheet open, so a player who comes back can still write', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    await appState('background');
    await advance(1000);
    expect(submits(fake.rpc)).toHaveLength(0);
    await appState('active');
    expect(screen.getByLabelText('Stad, svar 1 av 4').props.editable).toBe(true);
    await type('Örebro');
    expect(useAnswers.getState().answers[0]).toBe('Örebro');
  });

  it('does not send on a short interruption (iOS "inactive")', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    await type('Örebro');
    await appState('inactive');
    await advance(1000);
    expect(submits(fake.rpc)).toHaveLength(0);
    expect(screen.getByLabelText('Stad, svar 1 av 4').props.editable).toBe(true);
  });

  it('in the grace period, sends at once instead of waiting for a timer', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(collecting(), NOW)} />);
    await advance(100);
    expect(submits(fake.rpc)).toHaveLength(0);
    await appState('background');
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
  });

  it('in a hidden browser tab, waits for the round to end and then sends at once', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    await type('Örebro');
    await appState('background');
    await advance(1000);
    expect(submits(fake.rpc)).toHaveLength(0);
    await appState('active');
    expect(screen.getByLabelText('Stad, svar 1 av 4').props.editable).toBe(true);
    await appState('background');
    await screen.rerender(<RoundScreen data={initRoom(collecting(), NOW)} />);
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
    expect(submits(fake.rpc)[0]?.[1].p.answers).toEqual(['Örebro', '', '', '']);
  });

  it('sends before the grace ends even when the end of the round was never announced', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    await type('Örebro');
    await advance(60_000 + 3000 - SUBMIT_MARGIN_MS - 10);
    expect(submits(fake.rpc)).toHaveLength(0);
    await advance(20);
    expect(submits(fake.rpc)).toHaveLength(1);
  });

  it('without a deadline, waits while answering and sends at once in the grace period', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    const open = stateSnapshot('ANSWERING', { round: { deadlineAt: null, graceUntil: null } });
    const view = await render(<RoundScreen data={initRoom(open, NOW)} />);
    await advance(120_000);
    expect(submits(fake.rpc)).toHaveLength(0);
    const closing = stateSnapshot('COLLECTING', {
      room: { stateVersion: 13, deadlineAt: null },
      round: { deadlineAt: null, graceUntil: null },
    });
    await view.rerender(<RoundScreen data={initRoom(closing, NOW)} />);
    await advance(0);
    expect(submits(fake.rpc)).toHaveLength(1);
  });

  it('knows it is in the background when the screen opens there', async () => {
    // The React Native Jest mock has a function here, so it cannot be replaced the Jest way.
    const original = Object.getOwnPropertyDescriptor(AppState, 'currentState');
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    try {
      const fake = fakeSupabase({ submit_answers: () => ACK });
      await render(<RoundScreen data={initRoom(collecting(), NOW)} />);
      await advance(0);
      expect(submits(fake.rpc)).toHaveLength(1);
    } finally {
      if (original) Object.defineProperty(AppState, 'currentState', original);
    }
  });

  it('stops listening when the screen goes away', async () => {
    fakeSupabase({});
    const view = await render(<RoundScreen data={initRoom(answering(), NOW)} />);
    expect(listeners.length).toBeGreaterThan(0);
    await view.unmount();
    expect(remove).toHaveBeenCalledTimes(listeners.length);
  });
});
