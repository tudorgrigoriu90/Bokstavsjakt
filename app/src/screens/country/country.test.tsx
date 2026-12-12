import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { COUNTRY_FLAGS, switchCountry, useCountryNotice } from './country';
import { COUNTRY_NOTICE_MS, CountryNoticeHost } from './CountryNotice';
import { CountrySwitch } from './CountrySwitch';

afterEach(() => {
  resetStores();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('switchCountry (BJ-358)', () => {
  it('changes the game country and raises the notice once per change', () => {
    switchCountry('sv');
    expect(useCountryNotice.getState().shown).toBeNull();
    switchCountry('ro');
    expect(useSettings.getState().gameLanguage).toBe('ro');
    expect(useCountryNotice.getState()).toMatchObject({ shown: 'ro', id: 1 });
    // The UI language does not follow.
    expect(useSettings.getState().language).toBe('sv');
  });

  it('has a flag per country', () => {
    expect(COUNTRY_FLAGS).toMatchObject({ sv: '🇸🇪', ro: '🇷🇴' });
  });
});

describe('CountryNoticeHost', () => {
  it('shows Kubi with the flag and says it in the UI language, then closes by itself', async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<CountryNoticeHost />);
    expect(screen.queryByTestId('country-notice')).toBeNull();
    await act(() => switchCountry('ro'));
    expect(screen.getByText('Nu spelar du i Rumänien!')).toBeOnTheScreen();
    expect(screen.getByText(COUNTRY_FLAGS.ro, { includeHiddenElements: true })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Nu spelar du i Rumänien!');
    await act(() => jest.advanceTimersByTime(COUNTRY_NOTICE_MS));
    expect(screen.queryByTestId('country-notice')).toBeNull();
  });

  it('speaks Romanian to a Romanian UI and closes on a tap', async () => {
    useSettings.setState({ language: 'ro' });
    await render(<CountryNoticeHost />);
    await act(() => switchCountry('ro'));
    expect(screen.getByText('Acum joci în România!')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-notice'));
    expect(useCountryNotice.getState().shown).toBeNull();
    await act(() => switchCountry('sv'));
    expect(screen.getByText('Acum joci în Suedia!')).toBeOnTheScreen();
  });

  it('only fades in with reduced motion (NFR-ACC-4)', async () => {
    useSettings.setState({ reduceMotion: true, language: 'en' });
    await render(<CountryNoticeHost />);
    await act(() => switchCountry('ro'));
    expect(screen.getByText("You're now playing in Romania!")).toBeOnTheScreen();
    expect(screen.getByTestId('country-notice-flag', { includeHiddenElements: true })).toHaveStyle({
      transform: [{ rotate: '0deg' }],
    });
  });
});

describe('CountrySwitch', () => {
  it('shows the flag and switches country from a sheet', async () => {
    await render(
      <>
        <CountrySwitch />
        <CountryNoticeHost />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Land: Sverige. Byt land' }));
    expect(screen.getByText('Välj land')).toBeOnTheScreen();
    expect(screen.getByText('Valt')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-ro'));
    expect(useSettings.getState().gameLanguage).toBe('ro');
    expect(screen.getByRole('button', { name: 'Land: Rumänien. Byt land' })).toBeOnTheScreen();
    expect(screen.getByText('Nu spelar du i Rumänien!')).toBeOnTheScreen();
  });

  it('closes the sheet without a change', async () => {
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    await fireEvent.press(screen.getByTestId('country-sv'));
    expect(useSettings.getState().gameLanguage).toBe('sv');
    expect(useCountryNotice.getState().shown).toBeNull();
  });
});
