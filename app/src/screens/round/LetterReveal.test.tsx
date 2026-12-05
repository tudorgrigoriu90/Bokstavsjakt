import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import * as feedback from '@/lib/feedback';
import { useSettings } from '@/stores/settings';
import { motion } from '@/theme/tokens';

import { resetStores } from '../../../test/utils';
import { stateSnapshot } from '../../../test/room';
import { LetterReveal, REVEAL_FLIPS, revealDecoys, revealTimeline } from './LetterReveal';

/** Kubi is decorative (hidden from screen readers); the cube's label carries the letter. */
const HIDDEN = { includeHiddenElements: true };
const reveal = stateSnapshot('LETTER_REVEAL', { room: { deadlineAt: '2026-12-01T18:00:03.000Z' } });
const tile = () => screen.getByTestId('reveal-letter');
const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

let sound: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  sound = jest.spyOn(feedback, 'playSound').mockResolvedValue(true);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  resetStores();
});

describe('revealTimeline (BJ-339)', () => {
  it('laughs, spins with slowing flicks and lands within the reveal window', () => {
    const t = revealTimeline(REVEAL_FLIPS);
    // laugh, one step per decoy, the letter turning in, landed.
    expect(t.starts).toHaveLength(REVEAL_FLIPS + 3);
    expect(t.starts[0]).toBe(0);
    const gaps = t.starts.slice(2).map((s, i) => s - (t.starts[i + 1] as number));
    for (let i = 1; i < gaps.length; i++) {
      expect(gaps[i]).toBeGreaterThan(gaps[i - 1] as number);
    }
    expect(t.landedAt + t.popMs).toBeLessThanOrEqual(motion.reveal);
    expect(motion.reveal).toBeLessThanOrEqual(2000);
    expect(t.turnAwayMs).toBeLessThan(t.starts[1] as number);
  });
});

describe('revealDecoys', () => {
  const pool = ['A', 'B', 'K', 'M', 'R', 'Å', 'Ä', 'Ö'];

  it('picks letters from the pool other than the round letter, never twice in a row', () => {
    const d = revealDecoys(pool, 'R', () => 0);
    expect(d).toHaveLength(REVEAL_FLIPS);
    expect(d).not.toContain('R');
    for (let i = 1; i < d.length; i++) expect(d[i]).not.toBe(d[i - 1]);
  });

  it('always shows one of Å Ä Ö when the pool has them', () => {
    const d = revealDecoys(pool, 'R', () => 0);
    expect(d.some((l) => 'ÅÄÖ'.includes(l))).toBe(true);
    expect(revealDecoys(['A', 'B', 'C'], 'A', () => 0.5)).toEqual(['C', 'B', 'C', 'B', 'C']);
  });

  it('is empty when the pool holds only the letter', () => {
    expect(revealDecoys(['Ö'], 'Ö', Math.random)).toEqual([]);
    expect(revealDecoys(['Ö', 'A'], 'Ö', () => 0.99)).toEqual(['A', 'A', 'A', 'A', 'A']);
  });
});

describe('LetterReveal (BJ-173, BJ-339)', () => {
  it('Kubi laughs, spins through pool letters and lands on the round letter', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    await render(<LetterReveal snapshot={reveal} random={() => 0} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5' })).toBeOnTheScreen();
    expect(screen.getByTestId('kubi-laugh', HIDDEN)).toBeOnTheScreen();
    expect(tile()).toHaveTextContent('');
    expect(announce).toHaveBeenCalledWith('Omgång 2 av 5. Bokstaven är Ö.');
    // The decoys never leak to screen readers: the cube is always labelled with the real letter.
    expect(screen.getByLabelText('Bokstaven Ö')).toBeOnTheScreen();
    expect(screen.getByText('Bokstaven är Ö!')).not.toBeVisible();

    const { starts } = revealTimeline(REVEAL_FLIPS);
    await advance(starts[1] as number);
    expect(screen.getByTestId('kubi-letter', HIDDEN)).toBeOnTheScreen();
    expect(tile()).toHaveTextContent('A');
    expect(screen.getByLabelText('Bokstaven Ö')).toBeOnTheScreen();
    expect(sound).not.toHaveBeenCalled();

    await advance(2000);
    expect(tile()).toHaveTextContent('Ö');
    expect(screen.getByText('Bokstaven är Ö!')).toBeOnTheScreen();
    expect(screen.getByText('Stad · Land · Djur · Glass')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(sound).toHaveBeenCalledTimes(1);
    expect(sound).toHaveBeenCalledWith('letterReveal');
  });

  it('flicks through Å Ä Ö on the way', async () => {
    const seen: string[] = [];
    await render(<LetterReveal snapshot={reveal} random={() => 0} />);
    const { starts } = revealTimeline(REVEAL_FLIPS);
    for (let i = 1; i < starts.length; i++) {
      await advance((starts[i] as number) - (starts[i - 1] as number));
      seen.push(String(screen.getByTestId('reveal-cube-glyph', HIDDEN).props.children));
    }
    expect(seen).toEqual(['A', 'B', 'Å', 'B', 'A', 'Ö', 'Ö']);
  });

  it('jumps to the landed frame on a tap anywhere and plays the sound once', async () => {
    await render(<LetterReveal snapshot={reveal} random={() => 0.99} />);
    expect(tile()).not.toHaveTextContent('Ö');
    await fireEvent.press(screen.getByRole('button', { name: 'Börja skriva' }));
    expect(tile()).toHaveTextContent('Ö');
    expect(screen.getByText('Bokstaven är Ö!')).toBeOnTheScreen();
    expect(sound).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Börja skriva' }));
    await advance(2000);
    expect(sound).toHaveBeenCalledTimes(1);
  });

  it('with reduced motion Kubi winks and the letter fades in within 300 ms (no spin)', async () => {
    useSettings.setState({ reduceMotion: true });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    await render(<LetterReveal snapshot={reveal} />);
    expect(screen.getByTestId('kubi-wink', HIDDEN)).toBeOnTheScreen();
    expect(screen.queryByTestId('kubi-laugh', HIDDEN)).toBeNull();
    expect(tile()).toHaveTextContent('Ö');
    expect(screen.getByText('Bokstaven är Ö!')).toBeOnTheScreen();
    expect(sound).toHaveBeenCalledTimes(1);
    expect(motion.reduced.reveal).toBeLessThanOrEqual(300);
    await advance(300);
    expect(tile()).toHaveTextContent('Ö');
    expect(announce.mock.calls).toEqual([['Omgång 2 av 5. Bokstaven är Ö.']]);
  });

  it('stops the show when reduced motion turns on midway', async () => {
    await render(<LetterReveal snapshot={reveal} random={() => 0} />);
    expect(screen.getByTestId('kubi-laugh', HIDDEN)).toBeOnTheScreen();
    await act(async () => {
      useSettings.setState({ reduceMotion: true });
    });
    expect(tile()).toHaveTextContent('Ö');
    expect(screen.getByTestId('kubi-wink', HIDDEN)).toBeOnTheScreen();
    await advance(2000);
    expect(sound).toHaveBeenCalledTimes(1);
  });

  it('lands without flicks when the pool holds only the letter', async () => {
    const solo = stateSnapshot('LETTER_REVEAL', {
      room: { settings: { ...reveal.room.settings, letters: ['Ö'] } },
    });
    await render(<LetterReveal snapshot={solo} />);
    await advance(2000);
    expect(tile()).toHaveTextContent('Ö');
    expect(REVEAL_FLIPS).toBeGreaterThanOrEqual(4);
  });

  it('falls back to the room round and settings without a round', async () => {
    await render(<LetterReveal snapshot={stateSnapshot('LETTER_REVEAL', { round: null })} />);
    expect(screen.getByRole('header', { name: 'Omgång 2 av 5' })).toBeOnTheScreen();
  });

  it('cleans up its timers when it unmounts mid-show', async () => {
    const view = await render(<LetterReveal snapshot={reveal} />);
    await view.unmount();
    await advance(2000);
    expect(sound).not.toHaveBeenCalled();
  });
});
