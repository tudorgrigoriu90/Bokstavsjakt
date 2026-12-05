import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

/** Everything stored about the caller as one JSON object (FR-112). */
export function exportMyData(): Promise<RpcResponse<'export_my_data'>> {
  return callRpc('export_my_data', {});
}

/** Deletes everything stored about the caller, including the auth user (FR-111). */
export function deleteMyData(): Promise<RpcResponse<'delete_my_data'>> {
  return callRpc('delete_my_data', {});
}
