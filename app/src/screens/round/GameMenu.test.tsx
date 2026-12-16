import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { BackHandler } from 'react-native';

import { useAnswers } from '@/stores/answers';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { ROOM_ID } from '../../../test/room';
import { GameHeader } from './GameHeader';
import { GameMenuProvider } from './GameMenu';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));

const ROUND = 'c2d3e4f5-a6b7-4c8d-9e0f-1a2b3c4d5e6f';
const ACK = { accepted: true, receivedAt: '2026-12-01T18:01:31.000Z' };

function Game() {
  return (
    <GameMenuProvider roomId={ROOM_ID}>
      <GameHeader title="Omgång 1" letter="B" clockOffsetMs={0} />
    </GameMenuProvider>
  );
}

let back: (() => boolean) | null = null;
beforeEach(() => {
  back = null;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, fn) => {
    back = fn as () => boolean;
    return { remove: jest.fn() };
  });
  jest.mocked(router.replace).mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
  useAnswers.getState().reset();
});

describe('in-game menu (BJ-377)', () => {
  it('leaves on purpose: confirmation, answers flushed, leave_room, then Home', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK, leave_room: () => ({ ok: true }) });
    await useAnswers.getState().start(ROOM_ID, ROUND, 2);
    useAnswers.getState().setAnswer(0, 'Bergen');
    await render(<Game />);
    await fireEvent.press(screen.getByRole('button', { name: 'Spelmeny' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna spelet' }));
    expect(screen.getByText('Lämna spelet?')).toBeOnTheScreen();
    expect(fake.rpc).not.toHaveBeenCalledWith('leave_room', expect.anything());
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna' }));
    const names = fake.rpc.mock.calls.map(([n]) => n);
    expect(names).toEqual(['submit_answers', 'leave_room']);
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('shows the rules', async () => {
    fakeSupabase({});
    await render(<Game />);
    await fireEvent.press(screen.getByRole('button', { name: 'Spelmeny' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Regler' }));
    expect(screen.getByText(/Skriv ett ord per kategori/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Alla regler och ord' }));
    expect(router.push).toHaveBeenCalledWith('/settings/how-to-play');
  });

  it('Android back asks first; cancelling keeps the game', async () => {
    const fake = fakeSupabase({ leave_room: () => ({ ok: true }) });
    await render(<Game />);
    let handled = false;
    await act(async () => {
      handled = back?.() ?? false;
    });
    expect(handled).toBe(true);
    expect(screen.getByText('Lämna spelet?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(screen.queryByText('Lämna spelet?')).toBeNull();
    expect(fake.rpc).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('leaves even when the server cannot be reached', async () => {
    fakeSupabase({});
    await render(<Game />);
    await act(async () => {
      back?.();
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('flushes written answers when the room route goes away', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await useAnswers.getState().start(ROOM_ID, ROUND, 2);
    useAnswers.getState().setAnswer(0, 'Bergen');
    const view = await render(<Game />);
    await act(async () => view.unmount());
    expect(fake.rpc).toHaveBeenCalledWith('submit_answers', expect.anything());
  });

  it('has no menu button outside a game', async () => {
    await render(<GameHeader title="x" letter="B" clockOffsetMs={0} />);
    expect(screen.queryByRole('button', { name: 'Spelmeny' })).toBeNull();
  });
});
