/**
 * BJ-433: Czechia in the app. The country is enabled in the registry, so the country switch on
 * Home and the country choice in Settings list it; Czech is an app language of its own, and a
 * Czech room shows its "diacritics are optional" hint.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { SettingsScreen } from '../settings/SettingsScreen';
import { COUNTRY_FLAGS, switchCountry } from './country';
import { CountryNoticeHost } from './CountryNotice';
import { CountrySwitch } from './CountrySwitch';
import { RoomCountry } from './RoomCountry';

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

const renderSettings = () =>
  render(
    <SettingsScreen
      onBack={jest.fn()}
      onOpenBlocked={jest.fn()}
      onOpenAbout={jest.fn()}
      under13={false}
    />,
  );

describe('Czechia on Home (BJ-433)', () => {
  it('is listed beside Sweden and Romania, with its flag, and the switch selects it', async () => {
    expect(COUNTRY_FLAGS).toMatchObject({ cs: '🇨🇿' });
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-sv')).toBeOnTheScreen();
    expect(screen.getByTestId('country-ro')).toBeOnTheScreen();
    // Its name in Swedish comes from the registry ("names").
    expect(screen.getByText('🇨🇿  Tjeckien')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-cs'));
    expect(useSettings.getState().gameLanguage).toBe('cs');
  });

  it('greets a Czech UI in Czech', async () => {
    useSettings.setState({ language: 'cs' });
    await render(<CountryNoticeHost />);
    await act(() => switchCountry('cs'));
    expect(await screen.findByText('Teď hraješ v zemi Česko!')).toBeOnTheScreen();
  });
});

describe('Czechia in Settings (BJ-433)', () => {
  it('offers the country and the Czech app language', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByRole('radio', { name: '🇨🇿 Tjeckien' }));
    expect(useSettings.getState().gameLanguage).toBe('cs');
    // The app language does not follow the country; Čeština is a choice of its own.
    expect(useSettings.getState().language).toBe('sv');
    await fireEvent.press(screen.getByRole('radio', { name: 'Čeština' }));
    expect(useSettings.getState().language).toBe('cs');
  });
});

describe('a Czech room', () => {
  it('shows the country and the Czech "diacritics are optional" examples', async () => {
    await render(<RoomCountry language="cs" />);
    expect(screen.getByText('🇨🇿 Spelas i Tjeckien')).toBeOnTheScreen();
    expect(
      screen.getByText('Diakritiska tecken behövs inte: č = c, ř = r, ů = u.'),
    ).toBeOnTheScreen();
  });
});
