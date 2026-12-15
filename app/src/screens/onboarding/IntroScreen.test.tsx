import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type ViewStyle } from 'react-native';

import { useSettings } from '../../stores/settings';
import { resetStores } from '../../../test/utils';
import { IntroScreen } from './IntroScreen';

afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('IntroScreen (BJ-133)', () => {
  it('shows at most 3 cards with "Hoppa över" on every card', async () => {
    const onDone = jest.fn();
    await render(<IntroScreen onDone={onDone} />);
    expect(screen.getByRole('header', { name: 'En bokstav. Åtta kategorier.' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Bokstaven B')).toBeOnTheScreen();
    // Kubi greets on the start card (BJ-339).
    expect(screen.getByRole('image', { name: 'Kubi, bokstavskuben' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Sida 1 av 3')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Hoppa över' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
    expect(screen.getByRole('header', { name: 'Först klar trycker STOPP' })).toBeOnTheScreen();
    expect(screen.queryByRole('image', { name: 'Kubi, bokstavskuben' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Hoppa över' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
    expect(screen.getByRole('header', { name: 'Ni granskar varandra' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Sida 3 av 3')).toBeOnTheScreen();
    expect(onDone).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Kom igång' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('lets the player pick the answer layout on the first card (BJ-464)', async () => {
    await render(<IntroScreen onDone={jest.fn()} />);
    expect(screen.getByText('Hur vill du skriva?')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Lista' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Kort' }));
    expect(useSettings.getState().answerLayout).toBe('cards');
    expect(screen.getByRole('radio', { name: 'Kort' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
    expect(screen.queryByText('Hur vill du skriva?')).toBeNull();
  });

  it('explains the game with a worked example and the ways to play (BJ-482)', async () => {
    await render(<IntroScreen onDone={jest.fn()} />);
    expect(screen.getByText('Exempel med bokstaven B')).toBeOnTheScreen();
    expect(screen.getByLabelText('Land: Belgien')).toBeOnTheScreen();
    expect(screen.getByLabelText('Stad: Borås')).toBeOnTheScreen();
    expect(screen.getByLabelText('Djur: Björn')).toBeOnTheScreen();
    expect(screen.getByLabelText('Frukt: Banan')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
    expect(
      screen.getByText('Spela själv, mot datorn eller med vänner i ett rum (från 2 spelare).'),
    ).toBeOnTheScreen();
  });

  it('can be skipped from the first card', async () => {
    const onDone = jest.fn();
    await render(<IntroScreen onDone={onDone} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Hoppa över' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('slides normally and only cross-fades with reduced motion', async () => {
    await render(<IntroScreen onDone={jest.fn()} />);
    const moving = StyleSheet.flatten(screen.getByTestId('intro-card').props.style as ViewStyle);
    expect(JSON.stringify(moving?.transform)).toContain('translateX');
    expect(JSON.stringify(moving?.transform)).not.toBe('[{"translateX":0}]');

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<IntroScreen onDone={jest.fn()} />);
    const still = StyleSheet.flatten(screen.getByTestId('intro-card').props.style as ViewStyle);
    expect(still?.transform).toEqual([{ translateX: 0 }]);
  });
});
