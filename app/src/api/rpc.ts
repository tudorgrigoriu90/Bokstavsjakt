import { RPC, type RpcName, type RpcRequest, type RpcResponse } from '@bokstavsjakt/protocol';

import { ApiError, toApiError, type ApiErrorCode } from './errors';
import { getSupabase } from './supabase';

type RpcErrorListener = (code: ApiErrorCode) => void;
const listeners = new Set<RpcErrorListener>();

/** App-wide reactions to server error codes, e.g. `update_required` blocks the app (BJ-304). */
export function onRpcError(listener: RpcErrorListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function serverError(raw: unknown): ApiError {
  const err = toApiError(raw);
  for (const listener of listeners) listener(err.code);
  return err;
}

/**
 * Calls `fn(p jsonb)` as `supabase.rpc(name, { p })` (docs/API.md §1). The payload and the answer
 * are validated with the `@bokstavsjakt/protocol` schema for that RPC (strict: unknown keys fail,
 * NFR-SEC-9); every failure becomes an `ApiError` with a typed code.
 */
export async function callRpc<N extends RpcName>(
  name: N,
  payload: RpcRequest<N>,
): Promise<RpcResponse<N>> {
  const schemas = RPC[name];
  const checked = schemas.request.safeParse(payload);
  if (!checked.success) throw new ApiError('invalid_payload', `${name}: ${checked.error.message}`);
  let response: { data: unknown; error: unknown };
  try {
    response = await getSupabase().rpc(name, { p: checked.data });
  } catch (err) {
    throw toApiError(err);
  }
  if (response.error) throw serverError(response.error);
  const parsed = schemas.response.safeParse(response.data);
  if (!parsed.success) throw new ApiError('invalid_response', `${name}: ${parsed.error.message}`);
  return parsed.data as RpcResponse<N>;
}
