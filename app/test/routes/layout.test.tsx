import { useFonts } from 'expo-font';
import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';
import Home from '../../app/index';
import { completeOnboarding, fakeSupabase, resetStores, setTheme, testProfile } from '../utils';

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));

beforeEach(() => {
  fakeSupabase({ ensure_profile: () => testProfile() });
  completeOnboarding();
});

afterEach(() => {
  jest.mocked(useFonts).mockReset();
  resetStores();
});

describe('root layout', () => {
  it('renders the home route once fonts are loaded', async () => {
    jest.mocked(useFonts).mockReturnValue([true, null]);
    await renderRouter({ _layout: RootLayout, index: Home }, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
  });

  it('still renders with system fonts if loading fails, in dark mode', async () => {
    setTheme('dark');
    jest.mocked(useFonts).mockReturnValue([false, new Error('font')]);
    await renderRouter({ _layout: RootLayout, index: Home }, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
  });

  it('renders nothing while fonts load (splash stays up)', async () => {
    jest.mocked(useFonts).mockReturnValue([false, null]);
    await renderRouter({ _layout: RootLayout, index: Home }, { initialUrl: '/' });
    expect(screen.queryByRole('header')).toBeNull();
  });
});
