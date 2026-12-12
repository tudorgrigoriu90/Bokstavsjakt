/**
 * BJ-425: the country switch with a third country that is half built. The test-only country `qq`
 * (packages/game-core/test-vectors/countries/qq.json: Greek letters, no app text, disabled by
 * default) is added to this build's countries here only; it is never in the app bundle.
 */
import type * as GameCore from '@bokstavsjakt/game-core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type * as Source from '@/countries/source';
import { useSettings } from '@/stores/settings';
import { useAppVersion } from '@/version/appVersion';

import { resetStores } from '../../../test/utils';
import { SettingsScreen } from '../settings/SettingsScreen';
import { CountrySwitch } from './CountrySwitch';
import { RoomCountry } from './RoomCountry';

jest.mock('@/countries/source', () => {
  const actual = jest.requireActual<typeof Source>('@/countries/source');
  const { parseCountryDefinition } = jest.requireActual<typeof GameCore>('@bokstavsjakt/game-core');
  const file = jest.requireActual<{ definition: unknown }>(
    '../../../../packages/game-core/test-vectors/countries/qq.json',
  );
  return {
    ...actual,
    GAME_COUNTRIES: [...actual.GAME_COUNTRIES, parseCountryDefinition(file.definition)],
  };
});

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

const enableQq = () => act(() => useAppVersion.setState({ flags: { 'country.qq': true } }));

describe('the country switch on Home with a disabled third country', () => {
  it('lists Sweden and Romania and hides the disabled country', async () => {
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-sv')).toBeOnTheScreen();
    expect(screen.getByTestId('country-ro')).toBeOnTheScreen();
    expect(screen.queryByTestId('country-qq')).toBeNull();
  });

  it('lists it once remote config switches it on, and can switch to it', async () => {
    await render(<CountrySwitch />);
    await enableQq();
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-sv')).toBeOnTheScreen();
    expect(screen.getByTestId('country-ro')).toBeOnTheScreen();
    // Its name in Swedish comes from the registry ("names"), its flag too.
    expect(screen.getByText('🏴  Testlandet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-qq'));
    expect(useSettings.getState().gameLanguage).toBe('qq');
  });

  it("keeps the player's own country listed after it is switched off again", async () => {
    useSettings.setState({ gameLanguage: 'qq' as never });
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByTestId('country-qq')).toBeOnTheScreen();
  });
});

describe('the country choice in Settings with a disabled third country', () => {
  const renderSettings = () =>
    render(
      <SettingsScreen
        onBack={jest.fn()}
        onOpenBlocked={jest.fn()}
        onOpenAbout={jest.fn()}
        under13={false}
      />,
    );

  it('offers Sweden and Romania only, then the third country when it is switched on', async () => {
    await renderSettings();
    expect(screen.getByRole('radio', { name: '🇸🇪 Sverige' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '🇷🇴 Rumänien' })).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: '🏴 Testlandet' })).toBeNull();
    // Its app language has no texts in this build, so the language choice does not change.
    expect(screen.queryByRole('radio', { name: /Τεστ/ })).toBeNull();
    await enableQq();
    await fireEvent.press(screen.getByRole('radio', { name: '🏴 Testlandet' }));
    expect(useSettings.getState().gameLanguage).toBe('qq');
    expect(useSettings.getState().language).toBe('sv');
  });
});

describe("a room in the third country's lobby", () => {
  it('shows its name and its own "diacritics are optional" examples', async () => {
    await render(<RoomCountry language="qq" />);
    expect(screen.getByText('🏴 Spelas i Testlandet')).toBeOnTheScreen();
    expect(screen.getByText('Diakritiska tecken behövs inte: ά = α, ς = σ.')).toBeOnTheScreen();
  });
});
