import { fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { useToasts } from '@/components/Toast';
import { useGameHistory } from '@/stores/gameHistory';

import { resetStores } from '../../../test/utils';
import { ME, OTHER, ROOM_ID, stateSnapshot } from '../../../test/room';
import { gameShareText, ShareButton } from './ShareButton';
import type { RoundResult } from './results';

const ENDED = new Date('2026-12-01T20:30:00.000Z');

const round = (n: number, letter: string, mine: number[], total: number): RoundResult => ({
  roundNumber: n,
  letter,
  players: [
    { userId: ME, points: mine.reduce((a, b) => a + b, 0), total, rank: 1, prevRank: null },
    { userId: OTHER, points: 0, total: 0, rank: 2, prevRank: null },
  ],
  categories: mine.map((points, i) => ({
    index: i,
    name: 'Stad',
    answers: [
      {
        userId: ME,
        text: 'Örebro hemlig',
        valid: points > 0,
        points,
        reason: null,
        reports: 0,
        hostOverride: null,
      },
    ],
  })),
});

const R1 = round(1, 'R', [10, 5], 15);
const R2 = round(2, 'Ö', [15, 0], 30);

afterEach(() => {
  useGameHistory.getState().reset();
  useToasts.setState({ current: null });
  resetStores();
});

describe('share card (BJ-217)', () => {
  it('builds the text from letters, total and squares only — never answers or nicknames', () => {
    const text = gameShareText([R1], R2, ME, ENDED);
    expect(text).toBe('Bokstavsjakt 1 dec · R Ö · 30 p 🟩🟨🟩⬜');
    for (const secret of ['Örebro', 'hemlig', 'Saga', 'Stad']) expect(text).not.toContain(secret);
  });

  it('uses the history alone, or the final result alone', () => {
    expect(gameShareText([R1, R2], R2, ME, ENDED)).toBe('Bokstavsjakt 1 dec · R Ö · 30 p 🟩🟨🟩⬜');
    expect(gameShareText([], R2, ME, ENDED)).toBe('Bokstavsjakt 1 dec · Ö · 30 p 🟩⬜');
    expect(gameShareText([R1], null, ME, ENDED)).toBe('Bokstavsjakt 1 dec · R · 15 p 🟩🟨');
    expect(gameShareText([], null, ME, ENDED)).toBe('Bokstavsjakt 1 dec ·  · 0 p');
    expect(gameShareText([], R2, OTHER, ENDED)).toBe('Bokstavsjakt 1 dec · Ö · 0 p ⬜⬜');
  });

  it('opens the system share sheet', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    useGameHistory.getState().record(ROOM_ID, R1);
    useGameHistory.getState().record('other-room', R1);
    useGameHistory.getState().record(ROOM_ID, R1);
    const snapshot = stateSnapshot('GAME_OVER', { results: [R2] });
    await render(<ShareButton snapshot={snapshot} now={() => ENDED} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Dela' }));
    expect(share).toHaveBeenCalledWith({ message: 'Bokstavsjakt 1 dec · R Ö · 30 p 🟩🟨🟩⬜' });
  });

  it('shows a snackbar when sharing fails', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no'));
    await render(<ShareButton snapshot={stateSnapshot('GAME_OVER', { results: [R2] })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Dela' }));
    expect(useToasts.getState().current).toMatchObject({
      text: 'Något gick fel. Försök igen.',
      tone: 'error',
    });
  });
});
