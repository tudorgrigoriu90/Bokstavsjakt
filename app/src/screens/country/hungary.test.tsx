/**
 * BJ-441: Hungary in the app. The country is on in the registry, so Home and Settings list it,
 * the Hungarian texts are offered, and a Hungarian room shows its own "accents are optional"
 * examples (OQ-240).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { LanguageScreen } from '../onboarding/LanguageScreen';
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

describe('Hungary on Home', () => {
  it('lists Hungary next to Sweden and Romania and switches to it', async () => {
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-sv')).toBeOnTheScreen();
    expect(screen.getByTestId('country-ro')).toBeOnTheScreen();
    // Its name in Swedish comes from the registry ("names"), its flag too.
    expect(screen.getByText('🇭🇺  Ungern')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-hu'));
    expect(useSettings.getState().gameLanguage).toBe('hu');
  });
});

describe('Hungary in Settings', () => {
  const renderSettings = () =>
    render(
      <SettingsScreen
        onBack={jest.fn()}
        onOpenBlocked={jest.fn()}
        onOpenAbout={jest.fn()}
        under13={false}
      />,
    );

  it('offers the country and the Hungarian texts', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByRole('radio', { name: '🇭🇺 Ungern' }));
    expect(useSettings.getState().gameLanguage).toBe('hu');
    // The game country does not change the app language (OQ-70).
    expect(useSettings.getState().language).toBe('sv');
    expect(screen.getByText('🇭🇺 Magyar')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Magyar' }));
    expect(useSettings.getState().language).toBe('hu');
    expect(await screen.findByRole('header', { name: 'Beállítások' })).toBeOnTheScreen();
    // In Hungarian the country reads in Hungarian.
    expect(screen.getByRole('radio', { name: '🇭🇺 Magyarország' })).toBeOnTheScreen();
  });
});

describe('Hungarian at the first start', () => {
  it('offers Magyar, which also picks Hungary as the game country', async () => {
    await render(<LanguageScreen onDone={jest.fn()} suggested={null} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Magyar' }));
    expect(useSettings.getState().language).toBe('hu');
    expect(useSettings.getState().gameLanguage).toBe('hu');
    expect(screen.getByRole('header', { name: 'Válassz nyelvet' })).toBeOnTheScreen();
  });

  it('suggests Magyar on a Hungarian phone', async () => {
    await render(<LanguageScreen onDone={jest.fn()} suggested="hu" />);
    expect(useSettings.getState().language).toBe('hu');
  });
});

describe('a Hungarian room in the lobby', () => {
  it('shows its name and its own "accents are optional" examples', async () => {
    await render(<RoomCountry language="hu" />);
    expect(screen.getByText('🇭🇺 Spelas i Ungern')).toBeOnTheScreen();
    expect(
      screen.getByText('Diakritiska tecken behövs inte: á = a, é = e, ö = o, ő = o, ü = u, ű = u.'),
    ).toBeOnTheScreen();
  });

  it('reads in Hungarian for a Hungarian player', async () => {
    useSettings.setState({ language: 'hu' as never });
    await render(<RoomCountry language="hu" />);
    expect(screen.getByText('🇭🇺 Ország: Magyarország')).toBeOnTheScreen();
    expect(
      screen.getByText('Az ékezetek elhagyhatók: á = a, é = e, ö = o, ő = o, ü = u, ű = u.'),
    ).toBeOnTheScreen();
  });
});
