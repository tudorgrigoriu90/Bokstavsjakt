/**
 * BJ-429: Poland is a country players see and pick (Home and Settings), with Polish app text, a
 * Polish room label and its own "diacritics are optional" examples.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';
import { useAppVersion } from '@/version/appVersion';

import { resetStores } from '../../../test/utils';
import { SettingsScreen } from '../settings/SettingsScreen';
import { CountrySwitch } from './CountrySwitch';
import { RoomCountry } from './RoomCountry';

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('the country switch on Home with Poland', () => {
  it('lists Poland next to Sweden and Romania and switches to it', async () => {
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-sv')).toBeOnTheScreen();
    expect(screen.getByTestId('country-ro')).toBeOnTheScreen();
    expect(screen.getByText('🇵🇱  Polen')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-pl'));
    expect(useSettings.getState().gameLanguage).toBe('pl');
  });

  it('hides Poland when remote config switches it off, unless the player plays there', async () => {
    await render(<CountrySwitch />);
    await act(() => useAppVersion.setState({ flags: { 'country.pl': false } }));
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.queryByTestId('country-pl')).toBeNull();
  });
});

describe('the country and language choice in Settings with Poland', () => {
  const renderSettings = () =>
    render(
      <SettingsScreen
        onBack={jest.fn()}
        onOpenBlocked={jest.fn()}
        onOpenAbout={jest.fn()}
        under13={false}
      />,
    );

  it('offers Polska as a country and Polski as an app language', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByRole('radio', { name: '🇵🇱 Polen' }));
    expect(useSettings.getState().gameLanguage).toBe('pl');
    await fireEvent.press(screen.getByRole('radio', { name: /Polski/ }));
    expect(useSettings.getState().language).toBe('pl');
  });
});

describe("a room in Poland's lobby", () => {
  it('shows the country and the Polish "diacritics are optional" examples', async () => {
    await render(<RoomCountry language="pl" />);
    expect(screen.getByText('🇵🇱 Spelas i Polen')).toBeOnTheScreen();
    expect(
      screen.getByText('Diakritiska tecken behövs inte: ł = l, ż = z, ś = s.'),
    ).toBeOnTheScreen();
  });
});
