import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { resetStores, testProfile } from '../../test/utils';
import { useStoresHydrated } from './hydration';
import {
  nextOnboardingRoute,
  nextOnboardingStep,
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  useOnboarding,
} from './onboarding';
import { useSession } from './session';
import { useSettings } from './settings';
import { useAnalyticsId } from './analyticsId';

afterEach(resetStores);

describe('onboarding store', () => {
  it('starts with the language, then the intro, and is complete once every step is done', () => {
    expect(nextOnboardingStep(useOnboarding.getState())).toBe('language');
    expect(nextOnboardingRoute(useOnboarding.getState())).toBe('/onboarding/language');
    useOnboarding.getState().complete('language');
    expect(nextOnboardingStep(useOnboarding.getState())).toBe('intro');
    expect(nextOnboardingRoute(useOnboarding.getState())).toBe('/onboarding');
    useOnboarding.getState().complete('intro');
    expect(nextOnboardingRoute(useOnboarding.getState())).toBe('/onboarding/profile');
    for (const step of ONBOARDING_STEPS) useOnboarding.getState().complete(step);
    expect(nextOnboardingStep(useOnboarding.getState())).toBeNull();
    expect(nextOnboardingRoute(useOnboarding.getState())).toBeNull();
  });

  it('asks for analytics consent only after a confirmed age of 13+ (BJ-136)', () => {
    useOnboarding.setState({ done: { language: true, intro: true, profile: true, age: true } });
    expect(nextOnboardingStep(useOnboarding.getState())).toBeNull();
    expect(nextOnboardingStep(useOnboarding.getState(), { ageConfirmed: false })).toBeNull();
    expect(nextOnboardingRoute(useOnboarding.getState(), { ageConfirmed: true })).toBe(
      '/onboarding/consent',
    );
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    expect(nextOnboardingStep(useOnboarding.getState())).toBe('consent');
  });

  it('persists the flags so the cards never show again', async () => {
    useOnboarding.getState().complete('intro');
    const raw = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
    expect(JSON.parse(raw ?? '{}').state).toEqual({ done: { intro: true } });
    useOnboarding.setState({ done: {} });
    await AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, raw ?? '');
    await useOnboarding.persist.rehydrate();
    expect(useOnboarding.getState().done.intro).toBe(true);
  });
});

describe('useStoresHydrated', () => {
  it('waits for every persisted store', async () => {
    const spies = [useSettings, useOnboarding, useAnalyticsId].map((s) => {
      let listener: () => void = () => undefined;
      const hydrated = jest.spyOn(s.persist, 'hasHydrated').mockReturnValue(false);
      jest.spyOn(s.persist, 'onFinishHydration').mockImplementation((fn) => {
        listener = fn as () => void;
        return () => undefined;
      });
      return { hydrated, fire: () => listener() };
    });
    const { result } = await renderHook(() => useStoresHydrated());
    expect(result.current).toBe(false);
    for (const s of spies) s.hydrated.mockReturnValue(true);
    await act(() => spies[0]?.fire());
    expect(result.current).toBe(true);
    jest.restoreAllMocks();
  });

  it('is true immediately when already hydrated', async () => {
    const { result } = await renderHook(() => useStoresHydrated());
    expect(result.current).toBe(true);
  });
});
