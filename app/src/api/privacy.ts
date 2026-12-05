import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

/** Deletes everything stored about the caller, including the auth user (FR-111). */
export function deleteMyData(): Promise<RpcResponse<'delete_my_data'>> {
  return callRpc('delete_my_data', {});
}
