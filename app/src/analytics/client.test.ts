import { createAnalytics, POSTHOG_EU_BATCH_URL, type AnalyticsDeps } from './client';

function setup(overrides: Partial<AnalyticsDeps> = {}) {
  const state = { allowed: true, id: 'aaaaaaaa-0000-4000-8000-000000000000' as string | null };
  const fetch = jest.fn<Promise<{ ok: boolean }>, Parameters<AnalyticsDeps['fetch']>>(() =>
    Promise.resolve({ ok: true }),
  );
  const client = createAnalytics({
    apiKey: 'phc_public',
    isAllowed: () => state.allowed,
    getDistinctId: () => state.id,
    fetch,
    now: () => new Date('2026-12-03T10:00:00.000Z'),
    appVersion: '1.0.0',
    ...overrides,
  });
  return { client, fetch, state };
}

function body(call: Parameters<AnalyticsDeps['fetch']> | undefined) {
  return JSON.parse(call?.[1].body ?? '{}') as {
    api_key: string;
    batch: { event: string; distinct_id: string; timestamp: string; properties: object }[];
  };
}

describe('createAnalytics (ADR-0008)', () => {
  it('batches events to the PostHog EU endpoint without person profiles', async () => {
    const { client, fetch } = setup();
    expect(client.track('app_open', {})).toBe(true);
    expect(client.track('room_joined', { source: 'code' })).toBe(true);
    expect(client.queued()).toBe(2);
    await client.flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(POSTHOG_EU_BATCH_URL);
    expect(fetch.mock.calls[0]?.[1].method).toBe('POST');
    const sent = body(fetch.mock.calls[0]);
    expect(sent.api_key).toBe('phc_public');
    expect(sent.batch).toEqual([
      {
        event: 'app_open',
        timestamp: '2026-12-03T10:00:00.000Z',
        distinct_id: 'aaaaaaaa-0000-4000-8000-000000000000',
        properties: { $process_person_profile: false, $ip: null, app_version: '1.0.0' },
      },
      expect.objectContaining({
        event: 'room_joined',
        properties: expect.objectContaining({ source: 'code' }),
      }),
    ]);
    expect(client.queued()).toBe(0);
    await client.flush();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects events outside the list', () => {
    const { client } = setup();
    expect(client.track('app_open', { answer: 'Ö' })).toBe(false);
    expect(client.queued()).toBe(0);
  });

  it.each([
    ['without a key', { apiKey: undefined }, {}],
    ['without consent', {}, { allowed: false }],
    ['without an analytics id', {}, { id: null }],
  ])('is a no-op %s', async (_label, deps, state) => {
    const s = setup(deps);
    Object.assign(s.state, state);
    expect(s.client.track('app_open', {})).toBe(false);
    await s.client.flush();
    expect(s.fetch).not.toHaveBeenCalled();
  });

  it('drops the queue when consent is withdrawn before a flush', async () => {
    const { client, fetch, state } = setup();
    client.track('app_open', {});
    state.allowed = false;
    await client.flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(client.queued()).toBe(0);
  });

  it('retries once, then drops the batch', async () => {
    const { client, fetch } = setup();
    fetch.mockResolvedValue({ ok: false });
    client.track('app_open', {});
    await client.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(client.queued()).toBe(0);
  });

  it('treats a network error as a failed attempt', async () => {
    const { client, fetch } = setup();
    fetch.mockRejectedValueOnce(new Error('offline'));
    client.track('app_open', {});
    await client.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('reset clears the queue', () => {
    const { client } = setup();
    client.track('app_open', {});
    client.reset();
    expect(client.queued()).toBe(0);
  });

  it('uses the real clock by default', () => {
    const { client } = setup({ now: undefined });
    expect(client.track('app_open', {})).toBe(true);
  });
});
