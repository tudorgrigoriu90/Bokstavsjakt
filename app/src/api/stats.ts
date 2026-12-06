import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type MyStats = RpcResponse<'get_my_stats'>;
export type ExtendedStats = RpcResponse<'get_extended_stats'>;

/** The caller's stats, computed by the server (FR-130). Extended stats are separate (below). */
export function getMyStats(): Promise<MyStats> {
  return callRpc('get_my_stats', {});
}

/**
 * Pro extended stats (FR-131, BJ-272, protocol 4): per-category success, rarest own answers and
 * head-to-head. The server collects them for everyone but answers `pro_required` without Pro.
 */
export function getExtendedStats(): Promise<ExtendedStats> {
  return callRpc('get_extended_stats', {});
}
