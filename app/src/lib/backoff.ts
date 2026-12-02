export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  /** 0..1 share of the delay that is randomised (avoids thundering herds). */
  jitter?: number;
  random?: () => number;
}

/** Exponential backoff: base · 2^attempt, capped, with optional jitter (NFR-REL-2). */
export function backoffDelay(attempt: number, opts: BackoffOptions = {}): number {
  const { baseMs = 1000, maxMs = 30_000, jitter = 0, random = Math.random } = opts;
  const raw = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  if (jitter <= 0) return raw;
  const spread = raw * jitter;
  return Math.round(raw - spread + random() * spread);
}
