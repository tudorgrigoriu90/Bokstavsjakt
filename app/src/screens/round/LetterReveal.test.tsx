import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { stateSnapshot } from '../../../test/room';
import { LetterReveal, REVEAL_FLIPS } from './LetterReveal';

const reveal = stateSnapshot('LETTER_REVEAL', { room: { deadlineAt: '2026-12-01T18:00:03.000Z' } });
const tile = () => screen.getByTestId('reveal-letter');

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  resetStores();
});

describe('LetterReveal (BJ-173)', () => {
  it('flips through decoy letters and lands on the drawn letter within 2 s', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<LetterReveal snapshot={reveal} random={() => 0} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5' })).toBeOnTheScreen();
    expect(tile()).toHaveTextContent('A');
    expect(announce).toHaveBeenCalledWith('Omgång 2 av 5. Bokstaven är Ö.');
    // The decoys never leak to screen readers: the tile is always labelled with the real letter.
    expect(screen.getByLabelText('Bokstaven Ö')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(tile()).toHaveTextContent('Ö');
    expect(screen.getByText('Bokstaven är Ö!')).toBeOnTheScreen();
    expect(screen.getByText('Stad · Land · Djur · Glass')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('jumps to the final frame on a tap anywhere', async () => {
    await render(<LetterReveal snapshot={reveal} random={() => 0.99} />);
    expect(tile()).not.toHaveTextContent('Ö');
    await fireEvent.press(screen.getByRole('button', { name: 'Börja skriva' }));
    expect(tile()).toHaveTextContent('Ö');
  });

  it('shows the letter at once with reduced motion (fade, no flip)', async () => {
    useSettings.setState({ reduceMotion: true });
    await render(<LetterReveal snapshot={reveal} />);
    expect(tile()).toHaveTextContent('Ö');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(tile()).toHaveTextContent('Ö');
  });

  it('has nothing to flip when the pool holds only the letter', async () => {
    const solo = stateSnapshot('LETTER_REVEAL', {
      room: { settings: { ...reveal.room.settings, letters: ['Ö'] } },
    });
    await render(<LetterReveal snapshot={solo} />);
    expect(tile()).toHaveTextContent('Ö');
    expect(REVEAL_FLIPS).toBeGreaterThanOrEqual(4);
  });

  it('falls back to the room round and settings without a round', async () => {
    await render(<LetterReveal snapshot={stateSnapshot('LETTER_REVEAL', { round: null })} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5' })).toBeOnTheScreen();
  });
});
