import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import * as analytics from '@/analytics';
import { useEntitlements } from '@/stores/entitlements';

import { soloLetterPool } from '@/solo/solo';
import { useSettings } from '@/stores/settings';
import { SOLO_DEFAULTS, useSolo } from '@/stores/solo';
import { PROGRESS_DEFAULTS, useProgress } from '@/stores/progress';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { PassPlayScreen } from './PassPlayScreen';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

let network: ReturnType<typeof fakeSupabase>;
let fetchSpy: jest.SpyInstance;
const now = () => 1_000_000;
// Draws K from the Swedish pool.
const letterK = () => soloLetterPool().indexOf('K');

beforeEach(() => {
  useProgress.setState(PROGRESS_DEFAULTS);
  // Offline by design (AC3): any RPC or fetch would be a bug.
  network = fakeSupabase({});
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
  useSolo.setState({
    ...SOLO_DEFAULTS,
    categoryIds: ['klassiker.stad', 'klassiker.djur', 'klassiker.land'],
  });
  // 3–8 players on one phone is Pro (BJ-468); most tests play as Pro.
  useEntitlements.setState({ pro: true, packs: [], allPacks: false, loaded: true });
});
afterEach(() => {
  expect(network.rpc).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
  resetStores();
  useSolo.setState(SOLO_DEFAULTS);
  jest.clearAllMocks();
});

async function play(answers: Record<string, string>) {
  for (const [label, text] of Object.entries(answers)) {
    await fireEvent.changeText(screen.getByLabelText(label), text);
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
}

describe('Skicka runt (BJ-219)', () => {
  it('hands the phone over between turns and scores everyone with the same rules', async () => {
    const onExit = jest.fn();
    await render(<PassPlayScreen onExit={onExit} now={now} rng={letterK} />);
    expect(screen.getByText(/Inget skickas till servern/)).toBeOnTheScreen();
    expect(screen.getByText('Stad · Djur · Land')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('pass-players-inc'));
    await fireEvent.changeText(screen.getByLabelText('Spelare 1'), ' Anna ');
    await fireEvent.changeText(screen.getByLabelText('Spelare 2'), 'Bo');
    await fireEvent.press(screen.getByRole('radio', { name: '120 s' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));

    // Turn 1: hand-over first, then the answer sheet.
    expect(screen.getByRole('header', { name: 'Ge telefonen till Anna' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Anna – börja' }));
    expect(screen.getByText('Anna (1 av 3)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Bokstaven K')).toBeOnTheScreen();
    expect(screen.getByLabelText('120 sekunder kvar')).toBeOnTheScreen();
    await play({ 'Stad, svar 1 av 3': 'Kiruna', 'Djur, svar 2 av 3': 'Kxqzv' });

    // Turn 2: Anna's answers are gone from the screen.
    expect(screen.getByRole('header', { name: 'Ge telefonen till Bo' })).toBeOnTheScreen();
    expect(screen.queryByText('Kiruna')).toBeNull();
    expect(screen.queryByDisplayValue('Kiruna')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Bo – börja' }));
    expect(screen.getByLabelText('Stad, svar 1 av 3').props.value ?? '').toBe('');
    await play({ 'Stad, svar 1 av 3': 'kiruna' });

    // Turn 3: an unnamed player gets a default name.
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Spelare 3 – börja' }));
    await play({});

    expect(screen.getByText('Delad seger: Anna, Bo')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 1, Anna, 5 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 1, Bo, 5 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 3, Spelare 3, 0 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Anna, Kxqzv, 0 poäng')).toBeOnTheScreen();
    // BJ-485: a category someone missed shows words to look up.
    expect(screen.getAllByTestId('example-words').length).toBeGreaterThan(0);
    // Nothing from pass-and-play touches the personal best.
    expect(useSolo.getState().best).toBe(0);
    expect(useProgress.getState().gamesFinished).toBe(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Igen' }));
    expect(screen.getByDisplayValue(' Anna ')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('names a single winner and lets players leave a turn or the hand-over', async () => {
    await render(<PassPlayScreen onExit={jest.fn()} now={now} rng={letterK} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen.getByRole('header', { name: 'Skicka runt' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Spelare 1 – börja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen.getByRole('header', { name: 'Skicka runt' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Spelare 1 – börja' }));
    await play({ 'Stad, svar 1 av 3': 'Kiruna' });
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är Spelare 2 – börja' }));
    await play({});
    expect(screen.getByText('Spelare 1 vinner!')).toBeOnTheScreen();
  });

  it('free: 2 players, with a calm Pro note instead of a 3rd (BJ-468)', async () => {
    useEntitlements.setState({ pro: false });
    const track = jest.spyOn(analytics, 'track');
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<PassPlayScreen onExit={jest.fn()} now={now} />);
    expect(screen.getByTestId('pass-players-inc')).toBeDisabled();
    expect(screen.getByLabelText('Antal spelare, 2')).toBeOnTheScreen();
    expect(
      screen.getByText('Utan Pro: 2 spelare på samma telefon. Med Pro: upp till 8.'),
    ).toBeOnTheScreen();
    expect(track).toHaveBeenCalledWith('limit_hit', { limit: 'pass_players' });
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'limit' } });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Pro: no note', async () => {
    await render(<PassPlayScreen onExit={jest.fn()} now={now} />);
    expect(screen.queryByText(/Med Pro/)).toBeNull();
    expect(screen.getByTestId('pass-players-inc')).toBeEnabled();
  });

  it('keeps 2–8 players and works in Romanian', async () => {
    useSettings.setState({ language: 'ro' });
    await render(<PassPlayScreen onExit={jest.fn()} now={now} />);
    expect(screen.getByRole('header', { name: 'Dă mai departe' })).toBeOnTheScreen();
    const less = screen.getByTestId('pass-players-dec');
    await fireEvent.press(less);
    expect(screen.queryByLabelText('Jucătorul 3')).toBeNull();
    expect(screen.getByLabelText('Jucătorul 2')).toBeOnTheScreen();
    const more = screen.getByTestId('pass-players-inc');
    expect(less).toBeDisabled();
    for (let i = 0; i < 6; i += 1) await fireEvent.press(more);
    expect(more).toBeDisabled();
    expect(screen.getByLabelText('Număr de jucători, 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Jucătorul 8')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Jucătorul 9')).toBeNull();
  });
});
