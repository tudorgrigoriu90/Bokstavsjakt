import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAnalyticsId, randomId } from '../stores/analyticsId';
import { isAgeConfirmed, useSession } from '../stores/session';
import { useSettings } from '../stores/settings';
import { createAnalytics, FLUSH_INTERVAL_MS, type Analytics } from './client';
import type { EventName, EventProps } from './events';

/** Consent AND age ≥ 13 confirmed (no profiling of minors, BJ-135 AC3). */
export function analyticsAllowed(): boolean {
  return useSettings.getState().analyticsConsent === true && isAgeConfirmed(useSession.getState());
}

export const analytics: Analytics = createAnalytics({
  apiKey: process.env.EXPO_PUBLIC_POSTHOG_KEY,
  isAllowed: analyticsAllowed,
  getDistinctId: () => useAnalyticsId.getState().id,
  fetch: (url, init) => fetch(url, init),
});

/** Records an event from the documented list; a no-op without consent (FR-006). */
export function track<N extends EventName>(name: N, props: EventProps<N>): boolean {
  return analytics.track(name, props);
}

/** Keeps the analytics id in step with consent: created on yes, deleted (and queue dropped) on no. */
function syncConsent(granted: boolean): void {
  if (granted) {
    if (!useAnalyticsId.getState().id) useAnalyticsId.getState().setId(randomId());
  } else {
    if (useAnalyticsId.getState().id) useAnalyticsId.getState().setId(null);
    analytics.reset();
  }
}

// Any writer of `analyticsConsent` (this dialog, the Settings toggle, server sync) takes effect
// immediately (AC5).
useSettings.subscribe((s, prev) => {
  if (s.analyticsConsent !== prev.analyticsConsent) syncConsent(s.analyticsConsent === true);
});

/** The player's choice from the consent dialog or Settings. */
export function setAnalyticsConsent(granted: boolean): void {
  useSettings.getState().update({ analyticsConsent: granted });
  syncConsent(granted);
}

/** Root-layout hook: `app_open` once, flush every 30 s and when the app goes to background. */
export function useAnalyticsLifecycle(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    track('app_open', {});
    const timer = setInterval(() => void analytics.flush(), FLUSH_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void analytics.flush();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [enabled]);
}
