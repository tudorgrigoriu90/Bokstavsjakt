import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isAgeConfirmed, useSession } from './session';

/**
 * First-launch steps in order (docs/design/01-onboarding.md). The language comes first so the
 * intro is already in the player's language (BJ-351).
 */
export const ONBOARDING_STEPS = ['language', 'intro', 'profile', 'age', 'consent'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const ONBOARDING_ROUTES: Record<OnboardingStep, string> = {
  language: '/onboarding/language',
  intro: '/onboarding',
  profile: '/onboarding/profile',
  age: '/onboarding/age',
  consent: '/onboarding/consent',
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

export interface OnboardingContext {
  /** Under 13 (or unknown): the consent dialog is skipped, analytics stay off (BJ-135 AC3). */
  ageConfirmed: boolean;
}

function currentContext(): OnboardingContext {
  return { ageConfirmed: isAgeConfirmed(useSession.getState()) };
}

/** The first unfinished step, or null when onboarding is complete. */
export function nextOnboardingStep(
  state: Pick<OnboardingState, 'done'>,
  ctx: OnboardingContext = currentContext(),
): OnboardingStep | null {
  return (
    ONBOARDING_STEPS.find(
      (step) => !state.done[step] && !(step === 'consent' && !ctx.ageConfirmed),
    ) ?? null
  );
}

/** Route of the first unfinished step, or null. */
export function nextOnboardingRoute(
  state: Pick<OnboardingState, 'done'>,
  ctx: OnboardingContext = currentContext(),
): string | null {
  const step = nextOnboardingStep(state, ctx);
  return step ? ONBOARDING_ROUTES[step] : null;
}
