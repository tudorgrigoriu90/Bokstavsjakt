import { codeFromInvite } from './invite';

/** The `/r/<segment>` part of a link, wherever the site is hosted (`/Bokstavsjakt/r/…`, `kubi://r/…`, old `bokstavsjakt://r/…`). */
const INVITE_PATH = /(?:^|\/)r\/([^/?#]*)/u;

/**
 * Maps an incoming system URL to an app route (BJ-141, FR-011). `kubi://r/<CODE>` (and the old `bokstavsjakt://r/<CODE>`),
 * `https://<pages>/Bokstavsjakt/r/<CODE>` and the Pages fallback `…/r/?code=<CODE>` all become
 * `/r/<CODE>`. An invite with an invalid code still opens `/r/<segment>`, so the join flow can
 * show "no room with that code". Anything else is left unchanged.
 */
export function inviteRoute(path: string): string {
  const segment = INVITE_PATH.exec(path)?.[1];
  if (segment === undefined) return path;
  const code = codeFromInvite(path);
  if (code) return `/r/${code}`;
  return `/r/${encodeURIComponent(segment)}`;
}
