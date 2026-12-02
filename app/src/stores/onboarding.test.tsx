import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { resetStores } from '../../test/utils';
import { useStoresHydrated } from './hydration';
import {
  nextOnboardingRoute,
  nextOnboardingStep,
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  useOnboarding,
} from './onboarding';
import { useSettings } from './settings';

afterEach(resetStores);

describe('onboarding store', () => {
  it('starts with the intro and is complete once every step is done', () => {
    expect(nextOnboardingStep(useOnboarding.getState())).toBe('intro');
    expect(nextOnboardingRoute(useOnboarding.getState())).toBe('/onboarding');
    useOnboarding.getState().complete('intro');
    expect(nextOnboardingRoute(useOnboarding.getState())).toBe('/onboarding/profile');
    for (const step of ONBOARDING_STEPS) useOnboarding.getState().complete(step);
    expect(nextOnboardingStep(useOnboarding.getState())).toBeNull();
    expect(nextOnboardingRoute(useOnboarding.getState())).toBeNull();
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
    const spies = [useSettings, useOnboarding].map((s) => {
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
