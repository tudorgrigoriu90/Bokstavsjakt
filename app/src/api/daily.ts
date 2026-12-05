import type { RpcRequest, RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type DailyChallenge = RpcResponse<'get_daily'>;
export type DailyResult = RpcResponse<'submit_daily'>;

/** Today's (Europe/Stockholm) letter and categories, plus my result if I already played. */
export function getDaily(): Promise<DailyChallenge> {
  return callRpc('get_daily', {});
}

/**
 * One attempt per day (FR-070). The same idempotencyKey returns the stored result, also after
 * midnight, so an offline retry is safe. Errors: `already_played`, `wrong_day`.
 */
export function submitDaily(req: RpcRequest<'submit_daily'>): Promise<DailyResult> {
  return callRpc('submit_daily', req);
}
