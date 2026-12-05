import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type MyStats = RpcResponse<'get_my_stats'>;

/** The caller's stats, computed by the server (FR-130); `extended` only for Pro (FR-131). */
export function getMyStats(): Promise<MyStats> {
  return callRpc('get_my_stats', {});
}
