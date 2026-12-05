import type { ErrorEvent } from '@sentry/react-native';

import { useDailyDraft } from '@/stores/dailyDraft';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

import { resetStores, testProfile } from '../../test/utils';
import * as Sentry from '@sentry/react-native';

import { isEuDsn, scrubEvent, sentrySdk, startCrashReporting, type CrashSdk } from './index';

const DSN = 'https://abc123@o1.ingest.de.sentry.io/42';

function event(over: Partial<ErrorEvent> = {}): ErrorEvent {
  return {
    type: undefined,
    message: 'Kim lämnade rummet K7PX2M',
    exception: {
      values: [{ type: 'Error', value: 'join_room K7PX2M failed for Kim: Kanelbulle' }],
    },
    user: { id: 'u1', username: 'Kim', ip_address: '1.2.3.4' },
    breadcrumbs: [{ category: 'console', message: 'svar: Kanelbulle' }],
    extra: { answers: ['Kanelbulle'] },
    request: { url: 'https://x.supabase.co/rest/v1/rpc/send_chat', data: { text: 'hej' } },
    contexts: { device: { model: 'Pixel' } },
    tags: { screen: 'room' },
    ...over,
  };
}

describe('scrubEvent (BJ-321 AC2)', () => {
  it('drops user, breadcrumbs, extras and request bodies, masks codes and the nickname', () => {
    const out = scrubEvent(event(), { nickname: 'Kim', answers: ['Kanelbulle ', ''] });
    expect(out.user).toBeUndefined();
    expect(out.breadcrumbs).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.request).toEqual({ url: 'https://x.supabase.co/rest/v1/rpc/send_chat' });
    expect(out.message).toBe('[nickname] lämnade rummet [code]');
    expect(out.exception?.values?.[0]?.value).toBe(
      'join_room [code] failed for [nickname]: [answer]',
    );
    expect(out.contexts).toEqual({ device: { model: 'Pixel' } });
    expect(out.tags).toEqual({ screen: 'room' });
  });

  it('works without a nickname or message', () => {
    const out = scrubEvent(
      event({ message: undefined, exception: undefined, request: undefined }),
      {
        nickname: null,
        answers: [],
      },
    );
    expect(out.message).toBeUndefined();
    expect(out.request).toBeUndefined();
  });

  it('does not touch ordinary upper-case words of another length', () => {
    expect(
      scrubEvent(event({ message: 'BAD NUMBER in STOPP' }), { nickname: null, answers: [] })
        .message,
    ).toBe('BAD NUMBER in STOPP');
  });
});

it('keeps exception entries without a value', () => {
  const out = scrubEvent(event({ exception: { values: [{ type: 'Error' }] } }), {
    nickname: null,
    answers: [],
  });
  expect(out.exception?.values).toEqual([{ type: 'Error' }]);
});

describe('isEuDsn (AC3)', () => {
  it('accepts only the EU ingest region', () => {
    expect(isEuDsn(DSN)).toBe(true);
    expect(isEuDsn('https://abc@o1.ingest.sentry.io/42')).toBe(false);
    expect(isEuDsn('https://abc@o1.ingest.us.sentry.io/42')).toBe(false);
    expect(isEuDsn('not a url')).toBe(false);
    expect(isEuDsn(undefined)).toBe(false);
  });
});

describe('startCrashReporting (AC1)', () => {
  let sdk: jest.Mocked<CrashSdk>;
  beforeEach(() => {
    sdk = { init: jest.fn(), close: jest.fn(async () => true) };
  });
  afterEach(() => resetStores());

  const adult = () => useSession.setState({ profile: testProfile({ ageConfirmed: true }) });

  it('stays off without consent', () => {
    adult();
    const stop = startCrashReporting({ dsn: DSN, sdk });
    expect(sdk.init).not.toHaveBeenCalled();
    stop();
  });

  it('stays off without a DSN or with a non-EU DSN, even with consent', () => {
    adult();
    useSettings.setState({ analyticsConsent: true });
    startCrashReporting({ dsn: undefined, sdk })();
    startCrashReporting({ dsn: 'https://abc@o1.ingest.sentry.io/42', sdk })();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it('stays off for players who have not confirmed 13+', () => {
    useSettings.setState({ analyticsConsent: true });
    startCrashReporting({ dsn: DSN, sdk })();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it('starts on consent with scrubbing and no PII, and stops when consent is withdrawn', () => {
    adult();
    const stop = startCrashReporting({ dsn: DSN, sdk, environment: 'production' });
    useSettings.setState({ analyticsConsent: true });
    expect(sdk.init).toHaveBeenCalledTimes(1);
    const options = sdk.init.mock.calls[0]?.[0];
    expect(options).toMatchObject({
      dsn: DSN,
      environment: 'production',
      sendDefaultPii: false,
      enableAutoSessionTracking: true,
    });
    useSession.setState({ profile: testProfile({ ageConfirmed: true, nickname: 'Kim' }) });
    useDailyDraft.setState({
      draft: { date: '2026-12-01', answers: ['Kanelbulle'], idempotencyKey: 'k', deadline: 1 },
    });
    expect(options?.beforeSend(event(), {})?.exception?.values?.[0]?.value).toBe(
      'join_room [code] failed for [nickname]: [answer]',
    );
    expect(options?.beforeSend(event(), {})).toMatchObject({
      message: '[nickname] lämnade rummet [code]',
    });
    expect(options?.beforeBreadcrumb(null as never)).toBeNull();
    useDailyDraft.setState({ draft: null });
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    expect(options?.beforeSend(event(), {})?.message).toBe('Kim lämnade rummet [code]');
    useSettings.setState({ analyticsConsent: true, sound: false });
    expect(sdk.init).toHaveBeenCalledTimes(1);
    useSettings.setState({ analyticsConsent: false });
    expect(sdk.close).toHaveBeenCalledTimes(1);
    useSettings.setState({ analyticsConsent: true });
    expect(sdk.init).toHaveBeenCalledTimes(2);
    stop();
    useSettings.setState({ analyticsConsent: false });
    expect(sdk.close).toHaveBeenCalledTimes(1);
  });
});

describe('sentrySdk', () => {
  it('forwards to @sentry/react-native', async () => {
    sentrySdk.init({
      dsn: DSN,
      sendDefaultPii: false,
      enableAutoSessionTracking: true,
      beforeSend: (e) => e,
      beforeBreadcrumb: () => null,
    });
    await sentrySdk.close();
    expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: DSN }));
    expect(Sentry.close).toHaveBeenCalled();
  });
});
