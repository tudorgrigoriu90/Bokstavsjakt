import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Home from '../../app/index';
import OnboardingIntro from '../../app/onboarding/index';
import { useOnboarding } from '../../src/stores/onboarding';
import { completeOnboarding, resetStores } from '../utils';

afterEach(resetStores);

const routes = { index: Home, 'onboarding/index': OnboardingIntro };

describe('first launch routing (BJ-133)', () => {
  it('sends a first-time player to the intro, then home, and never again', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(
      await screen.findByRole('header', { name: 'En bokstav. Åtta kategorier.' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
    expect(useOnboarding.getState().done.intro).toBe(true);
  });

  it('goes straight home once onboarding is done', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
  });

  it('replays the intro from Settings and returns', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByRole('header', { name: 'Bokstavsjakt' });
    await act(() => router.push('/onboarding'));
    await fireEvent.press(await screen.findByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
  });

  it('replays without history and still lands home', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/onboarding' });
    await fireEvent.press(await screen.findByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Bokstavsjakt' })).toBeOnTheScreen();
  });
});
