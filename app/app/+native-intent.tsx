import { inviteRoute } from '@/lib/deepLink';

/** Rewrites invite links (custom scheme and App Links) to the `/r/[code]` route (BJ-141). */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return inviteRoute(path);
}
