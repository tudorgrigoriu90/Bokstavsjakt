import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import SoloRoute from '../../app/solo';
import { SOLO_DEFAULTS, useSolo } from '../../src/stores/solo';

function Home() {
  return <Text>hem</Text>;
}

afterEach(() => useSolo.setState(SOLO_DEFAULTS));

describe('/solo', () => {
  it('opens the solo setup and goes back', async () => {
    await renderRouter({ index: Home, solo: SoloRoute }, { initialUrl: '/' });
    await act(() => router.push('/solo'));
    expect(screen.getByRole('header', { name: 'Öva själv' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });
});

describe('solo store', () => {
  it('records a new best only when it beats the old one', () => {
    expect(useSolo.getState().recordScore(0)).toBe(false);
    expect(useSolo.getState().recordScore(30)).toBe(true);
    expect(useSolo.getState().recordScore(20)).toBe(false);
    expect(useSolo.getState().best).toBe(30);
  });
});
