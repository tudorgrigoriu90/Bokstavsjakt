import { act, render, screen } from '@testing-library/react-native';

import { initRoom } from '@/realtime/roomReducer';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { stateSnapshot } from '../../../test/room';
import { RoundScreen } from './RoundScreen';
import { ADVANCE_SLACK_MS, phaseDeadline } from './useAutoAdvance';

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
  resetStores();
});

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

describe('RoundScreen auto-advance', () => {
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
