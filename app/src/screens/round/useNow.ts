import { useEffect, useState } from 'react';

/**
 * The local clock, re-read every `tickMs` while mounted. Countdowns derive from it with
 * `remainingMs(deadline, clockOffsetMs, now)`; nothing is ever sent on this tick (PRD §6.3).
 * Keep the subscriber small (a header, a counter) so a tick never re-renders the inputs.
 */
export function useNow(tickMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}
