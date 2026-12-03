import { validateEvent, type EventName, type EventProps } from './events';

/** PostHog EU batch endpoint (ADR-0008). */
export const POSTHOG_EU_BATCH_URL = 'https://eu.i.posthog.com/batch/';
export const FLUSH_INTERVAL_MS = 30_000;

export interface AnalyticsDeps {
  /** Public PostHog project key; empty/undefined = no-op (OQ-5). */
  apiKey: string | undefined;
  /** True only with consent AND a confirmed age ≥ 13 (FR-006, BJ-135). Read on every call. */
  isAllowed: () => boolean;
  /** Random analytics id (never the Supabase user id); created on consent. */
  getDistinctId: () => string | null;
  fetch: (
    url: string,
    init: { method: string; headers: Record<string, string>; body: string },
  ) => Promise<{ ok: boolean }>;
  now?: () => Date;
  appVersion?: string;
}

interface QueuedEvent {
  event: EventName;
  properties: Record<string, unknown>;
  timestamp: string;
}

export interface Analytics {
  track: <N extends EventName>(name: N, props: EventProps<N>) => boolean;
  flush: () => Promise<void>;
  /** Drops anything queued (consent withdrawn). */
  reset: () => void;
  queued: () => number;
}

/**
 * Consent-gated, SDK-free analytics over PostHog's HTTP capture API. Without consent or key it is
 * a no-op and keeps no queue. Invalid events are rejected (returns false), never sent.
 */
export function createAnalytics(deps: AnalyticsDeps): Analytics {
  let queue: QueuedEvent[] = [];
  const now = deps.now ?? (() => new Date());

  function active(): boolean {
    return Boolean(deps.apiKey) && deps.isAllowed() && deps.getDistinctId() !== null;
  }

  async function send(batch: QueuedEvent[], distinctId: string): Promise<boolean> {
    try {
      const res = await deps.fetch(POSTHOG_EU_BATCH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: deps.apiKey,
          batch: batch.map((e) => ({
            event: e.event,
            timestamp: e.timestamp,
            distinct_id: distinctId,
            properties: {
              ...e.properties,
              $process_person_profile: false,
              $ip: null,
              app_version: deps.appVersion,
            },
          })),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  return {
    track(name, props) {
      if (validateEvent(name, props as Record<string, unknown>) !== null) return false;
      if (!active()) return false;
      queue.push({ event: name, properties: { ...props }, timestamp: now().toISOString() });
      return true;
    },
    async flush() {
      const distinctId = deps.getDistinctId();
      if (!active() || distinctId === null) {
        queue = [];
        return;
      }
      if (queue.length === 0) return;
      const batch = queue;
      queue = [];
      // One retry, then the batch is dropped (ADR-0008).
      if (!(await send(batch, distinctId)) && active()) await send(batch, distinctId);
    },
    reset() {
      queue = [];
    },
    queued: () => queue.length,
  };
}
