import {
  handleWebhook,
  isAuthorized,
  mapEvent,
  resolveUserId,
  restApply,
  timingSafeEqual,
} from '../functions/_shared/revenuecat';
import type { ApplyEvent, EntitlementEvent } from '../functions/_shared/revenuecat';

const UID = '0b6f6c2e-3c1d-4a5e-9f00-1234567890ab';
const UID2 = '9e3c1d2a-0000-4abc-8def-abcdefabcdef';
const SECRET = 's3cret-webhook-token';
const AT = Date.UTC(2026, 11, 1, 10, 0, 0);

const rcEvent = (over: Record<string, unknown> = {}) => ({
  api_version: '1.0',
  event: {
    id: 'evt-1',
    type: 'INITIAL_PURCHASE',
    app_user_id: UID,
    original_app_user_id: UID,
    aliases: [UID],
    product_id: 'se.bokstavsjakt.pro',
    entitlement_ids: ['pro'],
    environment: 'PRODUCTION',
    store: 'PLAY_STORE',
    event_timestamp_ms: AT,
    expiration_at_ms: null,
    ...over,
  },
});

const applied = (e: ReturnType<typeof mapEvent>): EntitlementEvent => {
  if (e.kind !== 'apply') throw new Error(`ignored: ${e.reason}`);
  return e.event;
};

describe('timingSafeEqual / isAuthorized', () => {
  it('compares exactly, including length and multi-byte characters', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
    expect(timingSafeEqual('', 'a')).toBe(false);
    expect(timingSafeEqual('å', 'a')).toBe(false);
    expect(timingSafeEqual('', '')).toBe(true);
  });

  it('accepts the secret with or without "Bearer "; nothing else', () => {
    expect(isAuthorized(SECRET, SECRET)).toBe(true);
    expect(isAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isAuthorized(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isAuthorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isAuthorized(null, SECRET)).toBe(false);
    expect(isAuthorized('', SECRET)).toBe(false);
  });
});

describe('resolveUserId', () => {
  it('prefers app_user_id, then aliases, then original_app_user_id; lower-cases', () => {
    expect(resolveUserId({ app_user_id: UID.toUpperCase() })).toBe(UID);
    expect(resolveUserId({ app_user_id: '$RCAnonymousID:abc', aliases: ['x', UID2] })).toBe(UID2);
    expect(resolveUserId({ app_user_id: '$RCAnonymousID:abc', original_app_user_id: UID })).toBe(
      UID,
    );
    expect(resolveUserId({ app_user_id: '$RCAnonymousID:abc', aliases: 'nope' })).toBeNull();
  });
});

describe('mapEvent', () => {
  it.each([
    'INITIAL_PURCHASE',
    'NON_RENEWING_PURCHASE',
    'RENEWAL',
    'PRODUCT_CHANGE',
    'UNCANCELLATION',
  ])('%s grants every entitlement id', (type) => {
    const e = applied(
      mapEvent(rcEvent({ type, entitlement_ids: ['pro', 'pack_jul', 'bogus id'] })),
    );
    expect(e).toEqual({
      eventId: 'evt-1',
      type,
      eventAt: new Date(AT).toISOString(),
      changes: [
        { userId: UID, productId: 'pro', active: true, expiresAt: null },
        { userId: UID, productId: 'pack_jul', active: true, expiresAt: null },
      ],
      payload: {
        productId: 'se.bokstavsjakt.pro',
        entitlementIds: ['pro', 'pack_jul'],
        environment: 'PRODUCTION',
        store: 'PLAY_STORE',
      },
    });
  });

  it.each(['EXPIRATION', 'REFUND'])('%s revokes', (type) => {
    expect(applied(mapEvent(rcEvent({ type }))).changes[0]?.active).toBe(false);
  });

  it('CANCELLATION: a refund or a one-time purchase revokes now; a cancelled subscription runs out', () => {
    const later = AT + 86_400_000;
    const cancel = (over: Record<string, unknown>) =>
      applied(mapEvent(rcEvent({ type: 'CANCELLATION', ...over }))).changes[0];
    expect(cancel({ cancel_reason: 'CUSTOMER_SUPPORT', expiration_at_ms: later })?.active).toBe(
      false,
    );
    expect(cancel({ cancel_reason: 'UNSUBSCRIBE', expiration_at_ms: null })?.active).toBe(false);
    expect(cancel({ cancel_reason: 'UNSUBSCRIBE', expiration_at_ms: AT - 1 })?.active).toBe(false);
    expect(cancel({ cancel_reason: 'UNSUBSCRIBE', expiration_at_ms: later })).toEqual({
      userId: UID,
      productId: 'pro',
      active: true,
      expiresAt: new Date(later).toISOString(),
    });
    expect(
      applied(mapEvent(rcEvent({ type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' }))).payload,
    ).toMatchObject({ cancelReason: 'UNSUBSCRIBE' });
  });

  it('maps the Club subscription (BJ-340) with its expiry', () => {
    const exp = Date.UTC(2027, 0, 1, 10, 0, 0);
    const e = applied(
      mapEvent(
        rcEvent({
          type: 'RENEWAL',
          product_id: 'se.bokstavsjakt.club.monthly',
          entitlement_ids: ['club'],
          expiration_at_ms: exp,
        }),
      ),
    );
    expect(e.changes).toEqual([
      { userId: UID, productId: 'club', active: true, expiresAt: new Date(exp).toISOString() },
    ]);
  });

  it('SUBSCRIPTION_EXTENDED moves the expiry (BJ-406)', () => {
    const exp = Date.UTC(2027, 0, 8, 10, 0, 0);
    const e = applied(
      mapEvent(
        rcEvent({
          type: 'SUBSCRIPTION_EXTENDED',
          entitlement_ids: ['club'],
          expiration_at_ms: exp,
        }),
      ),
    );
    expect(e.changes).toEqual([
      { userId: UID, productId: 'club', active: true, expiresAt: new Date(exp).toISOString() },
    ]);
  });

  it('BILLING_ISSUE keeps access until the store grace period ends (BJ-406)', () => {
    const exp = Date.UTC(2027, 0, 1, 10, 0, 0);
    const grace = Date.UTC(2027, 0, 17, 10, 0, 0);
    const issue = (over: Record<string, unknown>) =>
      mapEvent(rcEvent({ type: 'BILLING_ISSUE', entitlement_ids: ['club'], ...over }));
    expect(
      applied(issue({ expiration_at_ms: exp, grace_period_expiration_at_ms: grace })).changes,
    ).toEqual([
      { userId: UID, productId: 'club', active: true, expiresAt: new Date(grace).toISOString() },
    ]);
    expect(applied(issue({ expiration_at_ms: exp })).changes[0]?.expiresAt).toBe(
      new Date(exp).toISOString(),
    );
    // Without any expiry it must not turn into a lifetime grant.
    expect(issue({ expiration_at_ms: null })).toEqual({ kind: 'ignore', reason: 'no_expiry' });
  });

  it('TRANSFER moves between uuids, with or without entitlement ids', () => {
    const t = applied(
      mapEvent(
        rcEvent({
          type: 'TRANSFER',
          transferred_from: [UID.toUpperCase(), '$RCAnonymousID:x'],
          transferred_to: [UID2],
          entitlement_ids: null,
        }),
      ),
    );
    expect(t.changes).toEqual([]);
    expect(t.transfer).toEqual({ from: [UID], to: [UID2], productIds: null });
    expect(
      applied(
        mapEvent(
          rcEvent({
            type: 'TRANSFER',
            transferred_from: [UID],
            transferred_to: [UID2],
            entitlement_ids: ['pro'],
          }),
        ),
      ).transfer,
    ).toEqual({ from: [UID], to: [UID2], productIds: ['pro'] });
    expect(mapEvent(rcEvent({ type: 'TRANSFER', transferred_from: ['$RCAnonymousID:a'] }))).toEqual(
      { kind: 'ignore', reason: 'no_app_user' },
    );
  });

  it('ignores other event types, anonymous users, unknown entitlements and (optionally) sandbox', () => {
    expect(mapEvent(rcEvent({ type: 'SUBSCRIPTION_PAUSED' }))).toEqual({
      kind: 'ignore',
      reason: 'event_type',
    });
    expect(
      mapEvent(
        rcEvent({ app_user_id: '$RCAnonymousID:a', original_app_user_id: null, aliases: [] }),
      ),
    ).toEqual({ kind: 'ignore', reason: 'no_app_user' });
    expect(mapEvent(rcEvent({ entitlement_ids: ['gold'] }))).toEqual({
      kind: 'ignore',
      reason: 'no_entitlement',
    });
    // BJ-393: sandbox purchases are refused unless explicitly allowed.
    expect(mapEvent(rcEvent({ environment: 'SANDBOX' }))).toEqual({
      kind: 'ignore',
      reason: 'sandbox',
    });
    expect(mapEvent(rcEvent({ environment: 'SANDBOX' }), { allowSandbox: true }).kind).toBe(
      'apply',
    );
    expect(mapEvent(rcEvent({ environment: 'PRODUCTION' })).kind).toBe('apply');
  });

  it('keeps unknown payload fields out (no PII)', () => {
    const e = applied(
      mapEvent(
        rcEvent({
          subscriber_attributes: { $email: { value: 'a@b.se' } },
          product_id: 7,
          environment: null,
          store: undefined,
        }),
      ),
    );
    expect(e.payload).toEqual({
      productId: null,
      entitlementIds: ['pro'],
      environment: null,
      store: null,
    });
  });

  it.each([
    ['not an object', 'x'],
    ['no event', {}],
    ['event not an object', { event: [] }],
    ['no id', rcEvent({ id: undefined })],
    ['empty id', rcEvent({ id: '' })],
    ['no type', rcEvent({ type: 5 })],
    ['no timestamp', rcEvent({ event_timestamp_ms: undefined })],
    ['timestamp not finite', rcEvent({ event_timestamp_ms: Number.NaN })],
  ])('%s → bad_event', (_name, body) => {
    expect(() => mapEvent(body)).toThrow('bad_event');
  });
});

describe('handleWebhook', () => {
  const ok: ApplyEvent = () => Promise.resolve({ duplicate: false, applied: 1 });
  const post = (body: unknown, authorization: string | null = `Bearer ${SECRET}`) => ({
    method: 'POST',
    authorization,
    readBody: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
  });

  it('applies a valid event', async () => {
    const seen: EntitlementEvent[] = [];
    const res = await handleWebhook(post(rcEvent()), {
      secret: SECRET,
      apply: (e) => {
        seen.push(e);
        return ok(e);
      },
    });
    expect(res).toEqual({ status: 200, body: { ok: true, duplicate: false, applied: 1 } });
    expect(seen).toHaveLength(1);
  });

  it('refuses everything while the secret is not configured', async () => {
    expect(await handleWebhook(post(rcEvent()), { secret: undefined, apply: ok })).toEqual({
      status: 500,
      body: { error: 'not_configured' },
    });
    expect(
      (await handleWebhook(post(rcEvent(), 'Bearer '), { secret: '', apply: ok })).status,
    ).toBe(500);
  });

  it('401 for a missing or wrong secret, without calling apply', async () => {
    const apply = jest.fn(ok);
    for (const auth of [null, 'Bearer nope', SECRET.slice(0, -1)]) {
      expect(await handleWebhook(post(rcEvent(), auth), { secret: SECRET, apply })).toEqual({
        status: 401,
        body: { error: 'unauthorized' },
      });
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it('405 for other methods, 400 for bad bodies, 200 for ignored events', async () => {
    expect(
      (await handleWebhook({ ...post(rcEvent()), method: 'GET' }, { secret: SECRET, apply: ok }))
        .status,
    ).toBe(405);
    expect(await handleWebhook(post('{not json'), { secret: SECRET, apply: ok })).toEqual({
      status: 400,
      body: { error: 'bad_event' },
    });
    expect(
      await handleWebhook(post(rcEvent({ type: 'TEST' })), { secret: SECRET, apply: ok }),
    ).toEqual({ status: 200, body: { ignored: 'event_type' } });
    expect(
      await handleWebhook(post(rcEvent({ environment: 'SANDBOX' })), { secret: SECRET, apply: ok }),
    ).toEqual({ status: 200, body: { ignored: 'sandbox' } });
    expect(
      await handleWebhook(post(rcEvent({ environment: 'SANDBOX' })), {
        secret: SECRET,
        apply: ok,
        allowSandbox: true,
      }),
    ).toEqual({ status: 200, body: { ok: true, duplicate: false, applied: 1 } });
  });

  it('reads the body only after the secret matched (BJ-393)', async () => {
    const readBody = jest.fn(() => Promise.resolve(JSON.stringify(rcEvent())));
    expect(
      await handleWebhook(
        { method: 'POST', authorization: 'Bearer wrong', readBody },
        { secret: SECRET, apply: ok },
      ),
    ).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect(readBody).not.toHaveBeenCalled();
    expect(
      (
        await handleWebhook(
          { method: 'POST', authorization: `Bearer ${SECRET}`, readBody },
          { secret: SECRET, apply: ok },
        )
      ).status,
    ).toBe(200);
    expect(readBody).toHaveBeenCalledTimes(1);
  });

  it('500 when applying fails, so RevenueCat retries', async () => {
    expect(
      await handleWebhook(post(rcEvent()), {
        secret: SECRET,
        apply: () => Promise.reject(new Error('db down')),
      }),
    ).toEqual({ status: 500, body: { error: 'apply_failed' } });
  });
});

describe('restApply', () => {
  const event = applied(mapEvent(rcEvent()));

  it('POSTs { p: event } to the RPC with the service key', async () => {
    const fetchFn = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ duplicate: true, applied: 0 }),
      }),
    );
    const apply = restApply('https://x.supabase.co/', 'service-key', fetchFn);
    expect(await apply(event)).toEqual({ duplicate: true, applied: 0 });
    expect(fetchFn).toHaveBeenCalledWith(
      'https://x.supabase.co/rest/v1/rpc/apply_entitlement_event',
      {
        method: 'POST',
        headers: {
          apikey: 'service-key',
          authorization: 'Bearer service-key',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ p: event }),
      },
    );
  });

  it('tolerates a sparse body and throws on HTTP errors', async () => {
    const sparse = restApply('https://x', 'k', () =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }),
    );
    expect(await sparse(event)).toEqual({ duplicate: false, applied: 0 });
    const failing = restApply('https://x', 'k', () =>
      Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) }),
    );
    await expect(failing(event)).rejects.toThrow('apply_entitlement_event failed: 503');
  });
});
