/**
 * Server-clock helpers (PRD §6.3, BJ-159 AC4). Every snapshot carries `serverNow`; the offset
 * `server − local` turns server deadlines into local countdowns. The client never sends timer
 * ticks: countdowns are display only, the server decides when time is up.
 */

/** `serverNow − localNow` in ms (positive when the device clock is behind). */
export function clockOffsetMs(serverNow: string, localNowMs: number): number {
  const server = Date.parse(serverNow);
  return Number.isNaN(server) ? 0 : server - localNowMs;
}

/** The server's current time estimated from the local clock. */
export function serverTimeMs(offsetMs: number, localNowMs: number): number {
  return localNowMs + offsetMs;
}

/** Milliseconds left until a server deadline (never negative); null without a deadline. */
export function remainingMs(
  deadlineAt: string | null | undefined,
  offsetMs: number,
  localNowMs: number,
): number | null {
  if (!deadlineAt) return null;
  const deadline = Date.parse(deadlineAt);
  if (Number.isNaN(deadline)) return null;
  return Math.max(0, deadline - serverTimeMs(offsetMs, localNowMs));
}
