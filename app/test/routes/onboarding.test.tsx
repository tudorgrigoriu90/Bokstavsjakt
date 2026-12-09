import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Home from '../../app/index';
import OnboardingIntro from '../../app/onboarding/index';
import OnboardingLanguage from '../../app/onboarding/language';
import OnboardingAge from '../../app/onboarding/age';
import OnboardingConsent from '../../app/onboarding/consent';
import OnboardingProfile from '../../app/onboarding/profile';
import { useOnboarding } from '../../src/stores/onboarding';
import { useSettings } from '../../src/stores/settings';
import { completeOnboarding, fakeSupabase, resetStores, testProfile } from '../utils';

afterEach(resetStores);

const routes = {
  index: Home,
  'onboarding/index': OnboardingIntro,
  'onboarding/language': OnboardingLanguage,
  'onboarding/profile': OnboardingProfile,
  'onboarding/age': OnboardingAge,
  'onboarding/consent': OnboardingConsent,
};

describe('first launch routing (BJ-133, BJ-134)', () => {
  it('sends a first-time player to the intro, then home, and never again', async () => {
    fakeSupabase({ update_profile: (p) => testProfile(p as object) });
    await renderRouter(routes, { initialUrl: '/' });
    // The language comes first (BJ-351).
    expect(await screen.findByRole('header', { name: 'Choose your language' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('header', { name: 'En bokstav. Åtta kategorier.' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Vem är du?' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Åsa');
    await fireEvent.press(screen.getByRole('button', { name: 'Fortsätt' }));
    expect(await screen.findByRole('header', { name: 'Hur gammal är du?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är yngre än 13' }));
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
    expect(useOnboarding.getState().done.language).toBe(true);
    expect(useOnboarding.getState().done.intro).toBe(true);
    expect(useOnboarding.getState().done.profile).toBe(true);
    expect(useOnboarding.getState().done.age).toBe(true);
    expect(useOnboarding.getState().done.consent).toBeUndefined();
    expect(useSettings.getState().analyticsConsent).toBeNull();
  });

  it('asks a 13+ player for analytics consent after the age step (BJ-136)', async () => {
    fakeSupabase({ update_profile: (p) => testProfile(p as object) });
    useOnboarding.setState({ done: { language: true, intro: true, profile: true } });
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Jag är 13 år eller äldre' }));
    expect(
      await screen.findByRole('header', { name: 'Får vi lära oss av hur appen används?' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Nej tack' }));
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
    expect(useOnboarding.getState().done.consent).toBe(true);
    expect(useSettings.getState().analyticsConsent).toBe(false);
  });

  it('a fresh install in Romanian shows the intro and the next steps in Romanian (BJ-351)', async () => {
    fakeSupabase({ update_profile: (p) => testProfile(p as object) });
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Română, Romanian' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('header', { name: 'O literă. Opt categorii.' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Sari peste' }));
    expect(await screen.findByRole('header', { name: 'Cine ești?' })).toBeOnTheScreen();
    expect(useSettings.getState().language).toBe('ro');
  });

  it('goes straight home once onboarding is done', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
  });

  it('replays the intro from Settings and returns', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByRole('header', { name: 'Kubi' });
    await act(() => router.push('/onboarding'));
    await fireEvent.press(await screen.findByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
  });

  it('replays without history and still lands home', async () => {
    completeOnboarding();
    await renderRouter(routes, { initialUrl: '/onboarding' });
    await fireEvent.press(await screen.findByRole('link', { name: 'Hoppa över' }));
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
  });
});
