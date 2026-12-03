import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { resetStores, testProfile } from '../../test/utils';
import { randomId, useAnalyticsId } from '../stores/analyticsId';
import { useSession } from '../stores/session';
import { useSettings } from '../stores/settings';
import { analytics, analyticsAllowed, setAnalyticsConsent, track, useAnalyticsLifecycle } from '.';
import { FLUSH_INTERVAL_MS } from './client';

afterEach(() => {
  resetStores();
  analytics.reset();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const adult = () => useSession.setState({ profile: testProfile({ ageConfirmed: true }) });

describe('consent (FR-006)', () => {
  it('is off until the player says yes, and needs a confirmed age of 13+', () => {
    expect(analyticsAllowed()).toBe(false);
    setAnalyticsConsent(true);
    expect(analyticsAllowed()).toBe(false);
    adult();
    expect(analyticsAllowed()).toBe(true);
  });

  it('creates a random id on consent and deletes it when withdrawn', () => {
    setAnalyticsConsent(true);
    const id = useAnalyticsId.getState().id;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    setAnalyticsConsent(true);
    expect(useAnalyticsId.getState().id).toBe(id);
    setAnalyticsConsent(false);
    expect(useAnalyticsId.getState().id).toBeNull();
    expect(useSettings.getState().analyticsConsent).toBe(false);
  });

  it('follows the Settings toggle immediately (AC5)', () => {
    adult();
    useSettings.getState().update({ analyticsConsent: true });
    expect(useAnalyticsId.getState().id).not.toBeNull();
    useSettings.getState().update({ analyticsConsent: false });
    expect(useAnalyticsId.getState().id).toBeNull();
    expect(analytics.queued()).toBe(0);
    expect(track('app_open', {})).toBe(false);
  });

  it('track is a no-op without consent', () => {
    adult();
    expect(track('app_open', {})).toBe(false);
  });
});

describe('randomId', () => {
  it('falls back to Math.random without crypto', () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(randomId()).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });

  it('sets the version and variant bits', () => {
    expect(randomId((b) => b.fill(0))).toBe('00000000-0000-4000-8000-000000000000');
  });
});

describe('useAnalyticsLifecycle', () => {
  it('records app_open, flushes every 30 s and on background', async () => {
    jest.useFakeTimers();
    let listener: (s: AppStateStatus) => void = () => undefined;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      listener = fn as (s: AppStateStatus) => void;
      return { remove };
    });
    const flush = jest.spyOn(analytics, 'flush').mockResolvedValue();
    const trackSpy = jest.spyOn(analytics, 'track');
    const { rerender, unmount } = await renderHook(
      ({ enabled }: { enabled: boolean }) => useAnalyticsLifecycle(enabled),
      { initialProps: { enabled: false } },
    );
    expect(trackSpy).not.toHaveBeenCalled();
    await rerender({ enabled: true });
    expect(trackSpy).toHaveBeenCalledWith('app_open', {});
    jest.advanceTimersByTime(FLUSH_INTERVAL_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    listener('active');
    expect(flush).toHaveBeenCalledTimes(1);
    listener('background');
    expect(flush).toHaveBeenCalledTimes(2);
    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
