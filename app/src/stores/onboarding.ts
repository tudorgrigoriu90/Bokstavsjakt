import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** First-launch steps in order (docs/design/01-onboarding.md). */
export const ONBOARDING_STEPS = ['intro', 'profile', 'age'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const ONBOARDING_ROUTES: Record<OnboardingStep, string> = {
  intro: '/onboarding',
  profile: '/onboarding/profile',
  age: '/onboarding/age',
};

export interface OnboardingState {
  done: Partial<Record<OnboardingStep, true>>;
  complete: (step: OnboardingStep) => void;
}

export const ONBOARDING_STORAGE_KEY = 'bj.onboarding.v1';

/** Persisted flags so each first-launch step shows only once (FR-001). */
export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      done: {},
      complete: (step) => set((s) => ({ done: { ...s.done, [step]: true } })),
    }),
    {
      name: ONBOARDING_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ done }) => ({ done }),
    },
  ),
);

/** The first unfinished step, or null when onboarding is complete. */
export function nextOnboardingStep(state: Pick<OnboardingState, 'done'>): OnboardingStep | null {
  return ONBOARDING_STEPS.find((step) => !state.done[step]) ?? null;
}

/** Route of the first unfinished step, or null. */
export function nextOnboardingRoute(state: Pick<OnboardingState, 'done'>): string | null {
  const step = nextOnboardingStep(state);
  return step ? ONBOARDING_ROUTES[step] : null;
}
