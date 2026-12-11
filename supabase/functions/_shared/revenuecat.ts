/**
 * RevenueCat webhook logic (BJ-260, FR-123, NFR-SEC-7). Pure and runtime-neutral (Deno in the
 * Edge Function, Node in the Jest tests): the Edge Function only wires environment variables,
 * `fetch` and `Deno.serve` to `handleWebhook`.
 *
 * Flow: shared-secret Authorization check (constant-time) → parse the event → map it to
 * entitlement changes → `public.apply_entitlement_event` (service_role only), which is idempotent
 * by event id, ignores out-of-order events and logs every change.
 *
 * Identity: the app calls `Purchases.logIn(<Supabase uid>)`, so `app_user_id` is the uid. Events
 * for anonymous RevenueCat ids (no uuid anywhere) are acknowledged and ignored.
 * Products: RevenueCat entitlement identifiers are our product ids (`pro`, `club`, `all_packs`,
 * `pack_<id>`); store product ids may change without a server release.
 */

export interface WebhookRequest {
  method: string;
  authorization: string | null;
  /** Read only once the secret matched (BJ-393): an unauthenticated caller costs no body read. */
  readBody: () => Promise<string>;
}

export interface WebhookResponse {
  status: number;
  body: Record<string, unknown>;
}

export interface EntitlementChange {
  userId: string;
  productId: string;
  active: boolean;
  expiresAt: string | null;
}

/** What `public.apply_entitlement_event(p)` receives (camelCase, strict keys). */
export interface EntitlementEvent {
  eventId: string;
  type: string;
  eventAt: string;
  changes: EntitlementChange[];
  /** TRANSFER: entitlements move from users to users (`productIds` null = all of them). */
  transfer?: { from: string[]; to: string[]; productIds: string[] | null };
  /** Minimal, PII-free facts kept in the entitlement log. */
  payload: Record<string, unknown>;
}

export interface ApplyResult {
  duplicate: boolean;
  applied: number;
}

export type ApplyEvent = (event: EntitlementEvent) => Promise<ApplyResult>;

export interface WebhookDeps {
  /** REVENUECAT_WEBHOOK_SECRET; the endpoint refuses everything while it is unset. */
  secret: string | undefined;
  apply: ApplyEvent;
  /**
   * Apply SANDBOX (test) purchases (REVENUECAT_ALLOW_SANDBOX=true, for closed testing only).
   * Default: ignored, so a test purchase never grants Pro in production (BJ-393).
   */
  allowSandbox?: boolean;
}

const GRANT = new Set([
  'INITIAL_PURCHASE',
  'NON_RENEWING_PURCHASE',
  'RENEWAL',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  // BJ-406: the store moved the end of the period (e.g. a support extension).
  'SUBSCRIPTION_EXTENDED',
]);
const REVOKE = new Set(['EXPIRATION', 'REFUND']);
const HANDLED = new Set([...GRANT, ...REVOKE, 'CANCELLATION', 'TRANSFER', 'BILLING_ISSUE']);

const PRODUCT_ID = /^(pro|club|all_packs|pack_[a-z0-9_]+)$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Constant-time string comparison: the time depends only on the length of `expected`'s and
 * `actual`'s encodings, never on where they differ.
 */
export function timingSafeEqual(actual: string, expected: string): boolean {
  const a = new TextEncoder().encode(actual);
  const b = new TextEncoder().encode(expected);
  const n = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** RevenueCat sends the configured Authorization value verbatim; we accept it with or without "Bearer ". */
export function isAuthorized(header: string | null, secret: string): boolean {
  const value = header ?? '';
  // Evaluate both comparisons so the timing does not reveal which form was used.
  const plain = timingSafeEqual(value, secret);
  const bearer = timingSafeEqual(value, `Bearer ${secret}`);
  return plain || bearer;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function msToIso(v: unknown): string | null {
  return typeof v === 'number' && Number.isFinite(v) ? new Date(v).toISOString() : null;
}

/** The Supabase uid of the event: app_user_id, else an alias, else original_app_user_id. */
export function resolveUserId(event: Record<string, unknown>): string | null {
  const candidates = [event.app_user_id, ...stringList(event.aliases), event.original_app_user_id];
  const hit = candidates.find((c): c is string => typeof c === 'string' && UUID.test(c));
  return hit ? hit.toLowerCase() : null;
}

export type MapResult =
  { kind: 'apply'; event: EntitlementEvent } | { kind: 'ignore'; reason: string };

/** Maps a parsed webhook body to entitlement changes. Throws `Error('bad_event')` on malformed input. */
export function mapEvent(body: unknown, opts: { allowSandbox?: boolean } = {}): MapResult {
  if (!isRecord(body) || !isRecord(body.event)) throw new Error('bad_event');
  const e = body.event;
  const eventAt = msToIso(e.event_timestamp_ms);
  if (typeof e.id !== 'string' || e.id === '' || typeof e.type !== 'string' || !eventAt) {
    throw new Error('bad_event');
  }
  if (!HANDLED.has(e.type)) return { kind: 'ignore', reason: 'event_type' };
  if (!opts.allowSandbox && e.environment === 'SANDBOX')
    return { kind: 'ignore', reason: 'sandbox' };

  const productIds = stringList(e.entitlement_ids).filter((id) => PRODUCT_ID.test(id));
  const expiresAt = msToIso(e.expiration_at_ms);
  const payload: Record<string, unknown> = {
    productId: typeof e.product_id === 'string' ? e.product_id : null,
    entitlementIds: productIds,
    environment: typeof e.environment === 'string' ? e.environment : null,
    store: typeof e.store === 'string' ? e.store : null,
  };
  if (typeof e.cancel_reason === 'string') payload.cancelReason = e.cancel_reason;
  const base = { eventId: e.id, type: e.type, eventAt, payload };

  if (e.type === 'TRANSFER') {
    const uuids = (v: unknown) =>
      stringList(v)
        .filter((id) => UUID.test(id))
        .map((id) => id.toLowerCase());
    const from = uuids(e.transferred_from);
    const to = uuids(e.transferred_to);
    if (from.length === 0 && to.length === 0) return { kind: 'ignore', reason: 'no_app_user' };
    return {
      kind: 'apply',
      event: {
        ...base,
        changes: [],
        transfer: { from, to, productIds: productIds.length > 0 ? productIds : null },
      },
    };
  }

  const userId = resolveUserId(e);
  if (!userId) return { kind: 'ignore', reason: 'no_app_user' };
  if (productIds.length === 0) return { kind: 'ignore', reason: 'no_entitlement' };

  if (e.type === 'BILLING_ISSUE') {
    // BJ-406: the store is retrying the payment. Access stays until its grace period (or the
    // paid period) ends; EXPIRATION ends it if the retry fails. No expiry: never a lifetime grant.
    const grace = msToIso(e.grace_period_expiration_at_ms);
    const until = [grace, expiresAt]
      .filter((v): v is string => v !== null)
      .sort()
      .pop();
    if (!until) return { kind: 'ignore', reason: 'no_expiry' };
    return {
      kind: 'apply',
      event: {
        ...base,
        changes: productIds.map((productId) => ({
          userId,
          productId,
          active: true,
          expiresAt: until,
        })),
      },
    };
  }

  let active: boolean;
  if (GRANT.has(e.type)) {
    active = true;
  } else if (e.type === 'CANCELLATION') {
    // A refund (CUSTOMER_SUPPORT) or a one-time purchase (no expiry) ends access now; a
    // cancelled subscription stays active until it expires.
    active =
      e.cancel_reason !== 'CUSTOMER_SUPPORT' &&
      expiresAt !== null &&
      Date.parse(expiresAt) > Date.parse(eventAt);
  } else {
    active = false;
  }
  return {
    kind: 'apply',
    event: {
      ...base,
      changes: productIds.map((productId) => ({ userId, productId, active, expiresAt })),
    },
  };
}

/** The whole webhook: status codes are what RevenueCat needs (non-2xx → it retries later). */
export async function handleWebhook(
  req: WebhookRequest,
  deps: WebhookDeps,
): Promise<WebhookResponse> {
  if (!deps.secret) return { status: 500, body: { error: 'not_configured' } };
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };
  if (!isAuthorized(req.authorization, deps.secret)) {
    return { status: 401, body: { error: 'unauthorized' } };
  }
  let mapped: MapResult;
  try {
    mapped = mapEvent(JSON.parse(await req.readBody()) as unknown, {
      allowSandbox: deps.allowSandbox,
    });
  } catch {
    return { status: 400, body: { error: 'bad_event' } };
  }
  if (mapped.kind === 'ignore') return { status: 200, body: { ignored: mapped.reason } };
  try {
    const result = await deps.apply(mapped.event);
    return { status: 200, body: { ok: true, ...result } };
  } catch {
    return { status: 500, body: { error: 'apply_failed' } };
  }
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** `apply` through PostgREST: POST /rest/v1/rpc/apply_entitlement_event with the service key. */
export function restApply(supabaseUrl: string, serviceKey: string, fetchFn: FetchLike): ApplyEvent {
  return async (event) => {
    const res = await fetchFn(
      `${supabaseUrl.replace(/\/+$/u, '')}/rest/v1/rpc/apply_entitlement_event`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          authorization: `Bearer ${serviceKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ p: event }),
      },
    );
    if (!res.ok) throw new Error(`apply_entitlement_event failed: ${res.status}`);
    const body = (await res.json()) as Partial<ApplyResult>;
    return { duplicate: body.duplicate === true, applied: Number(body.applied ?? 0) };
  };
}
