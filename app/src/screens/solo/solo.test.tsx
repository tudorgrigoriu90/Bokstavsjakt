import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Linking, StyleSheet, type ViewStyle } from 'react-native';

import { soloCategories } from '@/solo/solo';
import { useSolo, SOLO_DEFAULTS } from '@/stores/solo';
import { PROGRESS_DEFAULTS, useProgress } from '@/stores/progress';
import { useSettings } from '@/stores/settings';
import { darkColors, lightColors } from '@/theme/tokens';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { SoloScreen } from './SoloScreen';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const flat = (style: unknown): ViewStyle => StyleSheet.flatten(style as ViewStyle) ?? {};

let network: ReturnType<typeof fakeSupabase>;
let fetchSpy: jest.SpyInstance;
let clock = 0;
const now = () => clock;

beforeEach(() => {
  useProgress.setState(PROGRESS_DEFAULTS);
  jest.useFakeTimers();
  clock = 1_000_000;
  // Network disabled: any RPC or fetch would be a bug (FR-074 works offline).
  network = fakeSupabase({});
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
  useSolo.setState({
    ...SOLO_DEFAULTS,
    categoryIds: ['klassiker.stad', 'klassiker.djur', 'klassiker.land'],
  });
});
afterEach(() => {
  expect(network.rpc).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
  jest.useRealTimers();
  resetStores();
  useSolo.setState(SOLO_DEFAULTS);
  jest.clearAllMocks();
});

async function startWithLetter(letter: string) {
  await fireEvent.press(screen.getByRole('radio', { name: 'Välj själv' }));
  expect(screen.getByRole('button', { name: 'Börja' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: `Bokstaven ${letter}` }));
  await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));
}

async function tick(ms: number) {
  clock += ms;
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('Öva själv', () => {
  it('plays a full offline round scored by the dictionary', async () => {
    const onExit = jest.fn();
    await render(<SoloScreen onExit={onExit} now={now} />);
    expect(screen.getByRole('header', { name: 'Öva själv' })).toBeOnTheScreen();
    expect(screen.getByText('Stad · Djur · Land')).toBeOnTheScreen();
    expect(screen.getByText('Rekord: 0 p')).toBeOnTheScreen();
    await startWithLetter('K');

    expect(screen.getByLabelText('Bokstaven K')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Stad, svar 1 av 3'), 'Kiruna');
    await fireEvent.changeText(screen.getByLabelText('Djur, svar 2 av 3'), 'Sork');
    expect(screen.getByText(/Börjar inte på K/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Djur, svar 2 av 3'), 'Κάστορας');
    expect(
      screen.getByText(/Ett annat alfabet: byt tangentbord för att skriva K/),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Djur, svar 2 av 3'), 'Kxqzv');
    expect(screen.getByText('2/3 ifyllda')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));

    expect(screen.getByRole('header', { name: 'Resultat' })).toBeOnTheScreen();
    expect(screen.getByText('K · 10 p (rekord 10)')).toBeOnTheScreen();
    expect(screen.getByText('Nytt rekord!')).toBeOnTheScreen();
    expect(screen.getByLabelText('Stad, Kiruna, känt ord, 10 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Djur, Kxqzv, inte i ordlistan, 0 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Land, (tomt), inte i ordlistan, 0 poäng')).toBeOnTheScreen();
    expect(useSolo.getState().best).toBe(10);
    // BJ-485: the missed categories show words to look up; the known one does not.
    const examples = screen.getAllByTestId('example-words');
    expect(examples).toHaveLength(2);
    const [firstExamples] = examples;
    if (!firstExamples) throw new Error('no examples');
    const [link] = within(firstExamples).getAllByRole('link');
    if (!link) throw new Error('no link');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(link);
    expect(open).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/www\.google\.com\/search\?q=K.*%20svenska&safe=active$/),
    );
    expect(useProgress.getState().gamesFinished).toBe(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Igen' }));
    expect(screen.getByText('Rekord: 10 p')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('plays against bots with the normal scoring and leaves the best untouched (BJ-218)', async () => {
    await render(<SoloScreen onExit={jest.fn()} now={now} rng={() => 0} />);
    expect(screen.queryByRole('radiogroup', { name: 'Svårighet' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: '2' }));
    expect(useSolo.getState().botCount).toBe(2);
    expect(screen.getByRole('radio', { name: 'Mellan' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Svår' }));
    expect(useSolo.getState().botLevel).toBe('hard');
    expect(screen.getByText(/Rekord räknas bara när du övar ensam/)).toBeOnTheScreen();
    await startWithLetter('K');
    await fireEvent.changeText(screen.getByLabelText('Stad, svar 1 av 3'), 'Kiruna');
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));

    expect(screen.getByRole('header', { name: 'Ställning' })).toBeOnTheScreen();
    expect(screen.getByText(/^Plats \d av 3 · \d+ p$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Plats \d, Du, \d+ poäng$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Plats \d, Pixel, \d+ poäng$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Plats \d, Volt, \d+ poäng$/)).toBeOnTheScreen();
    // Both hard bots draw the same word (rng 0), so they share 5 points each where they answer.
    expect(screen.getAllByLabelText(/^Pixel, .+, 5 poäng$/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Du, Kiruna, (5|10) poäng$/)).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Du, (tomt), 0 poäng')).toHaveLength(2);
    expect(useSolo.getState().best).toBe(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Igen' }));
    expect(screen.getByRole('radio', { name: '2' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Inga' }));
    expect(screen.queryByRole('radiogroup', { name: 'Svårighet' })).toBeNull();
  });

  it('ends the round when time runs out, with a warning in the last 10 s', async () => {
    useSolo.setState({ seconds: 60 });
    await render(<SoloScreen onExit={jest.fn()} now={now} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Börja' }));
    expect(screen.getByLabelText('60 sekunder kvar')).toBeOnTheScreen();
    expect(
      flat(screen.getByTestId('solo-timer-fill', { includeHiddenElements: true }).props.style)
        .backgroundColor,
    ).toBe(lightColors.accent);
    await tick(51_000);
    expect(screen.getByLabelText('9 sekunder kvar')).toBeOnTheScreen();
    expect(
      flat(screen.getByTestId('solo-timer-fill', { includeHiddenElements: true }).props.style)
        .backgroundColor,
    ).toBe(lightColors.timerLow);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    await tick(10_000);
    expect(screen.getByRole('header', { name: 'Resultat' })).toBeOnTheScreen();
    expect(screen.queryByText('Nytt rekord!')).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('chooses time and categories (3–15, dictionary only)', async () => {
    await render(<SoloScreen onExit={jest.fn()} now={now} />);
    await fireEvent.press(screen.getByRole('radio', { name: '120 s' }));
    expect(useSolo.getState().seconds).toBe(120);
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra kategorier, 3 valda' }));
    expect(screen.getByText('Här finns bara kategorier med ordlista.')).toBeOnTheScreen();
    expect(screen.getByText('3 valda (3–15)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Stad' }));
    expect(screen.getByRole('button', { name: 'Spara' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Växt' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Förnamn' }));
    expect(screen.getByRole('checkbox', { name: 'Förnamn' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(useSolo.getState().categoryIds).toEqual([
      'klassiker.djur',
      'klassiker.land',
      'klassiker.vaxt',
      'klassiker.fornamn',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra kategorier, 4 valda' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Yrke' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(useSolo.getState().categoryIds).toHaveLength(4);
  });

  it('caps the selection at 15 categories', async () => {
    const all = soloCategories().map((c) => c.id);
    useSolo.setState({ categoryIds: all.slice(-15) });
    await render(<SoloScreen onExit={jest.fn()} now={now} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra kategorier, 15 valda' }));
    const [first] = screen.getAllByRole('checkbox');
    if (!first) throw new Error('no checkbox');
    expect(first).not.toBeChecked();
    await fireEvent.press(first);
    expect(screen.getByText('15 valda (3–15)')).toBeOnTheScreen();
    expect(first).not.toBeChecked();
  });

  it('quits a round back to the setup and works in English and dark mode', async () => {
    useSettings.setState({ language: 'en', theme: 'dark' });
    await render(<SoloScreen onExit={jest.fn()} now={now} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(
      flat(screen.getByTestId('solo-timer-fill', { includeHiddenElements: true }).props.style)
        .backgroundColor,
    ).toBe(darkColors.accent);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('header', { name: 'Practise solo' })).toBeOnTheScreen();
  });
});
