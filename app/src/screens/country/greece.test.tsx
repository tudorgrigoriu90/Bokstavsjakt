/**
 * BJ-437: Greece is a country players can pick, on Home and in Settings, and Greek is an app
 * language with its own texts. Greek UI text is never upper-cased with its accents.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { Button } from '../../components/Button';
import { SectionHeader } from '../../components/ListRow';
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

describe('Greece on Home (BJ-437)', () => {
  it('is listed with its flag and Swedish name, and can be picked', async () => {
    await render(<CountrySwitch />);
    await fireEvent.press(screen.getByTestId('country-switch'));
    expect(screen.getByText('🇬🇷  Grekland')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('country-el'));
    expect(useSettings.getState().gameLanguage).toBe('el');
  });
});

describe('Greece and Greek in Settings (BJ-437)', () => {
  const renderSettings = () =>
    render(
      <SettingsScreen
        onBack={jest.fn()}
        onOpenBlocked={jest.fn()}
        onOpenAbout={jest.fn()}
        under13={false}
      />,
    );

  it('offers Greece as a country and Ελληνικά as an app language', async () => {
    await renderSettings();
    await fireEvent.press(screen.getByRole('radio', { name: '🇬🇷 Grekland' }));
    expect(useSettings.getState().gameLanguage).toBe('el');
    await fireEvent.press(screen.getByRole('radio', { name: /Ελληνικά/ }));
    expect(useSettings.getState().language).toBe('el');
    // The screen now reads in Greek.
    expect(screen.getByText('Ρυθμίσεις')).toBeOnTheScreen();
  });
});

describe('a Greek room', () => {
  it('shows the Greek "accents are optional" examples in Greek', async () => {
    await act(() => useSettings.setState({ language: 'el' }));
    await render(<RoomCountry language="el" />);
    expect(screen.getByText(/ά = α, ϊ = ι, ς = σ/)).toBeOnTheScreen();
  });
});

describe('Greek capitals (OQ-237)', () => {
  it('writes button labels and section headers in capitals without tonos', async () => {
    await act(() => useSettings.setState({ language: 'el' }));
    await render(
      <>
        <Button label="Άλλαξε πληκτρολόγιο" onPress={jest.fn()} />
        <SectionHeader title="Ρυθμίσεις παιχνιδιού" />
      </>,
    );
    expect(screen.getByText('ΑΛΛΑΞΕ ΠΛΗΚΤΡΟΛΟΓΙΟ')).toBeOnTheScreen();
    expect(screen.getByText('ΡΥΘΜΙΣΕΙΣ ΠΑΙΧΝΙΔΙΟΥ')).toBeOnTheScreen();
  });
});
