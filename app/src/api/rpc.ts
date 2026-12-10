import {
  RPC,
  safeParseTolerant,
  type RpcName,
  type RpcRequest,
  type RpcResponse,
} from '@bokstavsjakt/protocol';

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

type Fields = Record<string, unknown>;

/**
 * Answers from a server that is one contract version behind. The web client is deployed on every
 * push, while migrations are applied by hand afterwards, so for a while a new client talks to an
 * older database. Each entry adds the fields that server does not send yet, before the strict
 * parse; what the server does send always wins. Delete an entry once its migration runs everywhere.
 */
const OLDER_SERVER: Readonly<Partial<Record<RpcName, (answer: Fields) => Fields>>> = {
  // Before protocol 9 (BJ-340, 20261210110000_bj_club_entitlement.sql) there was no Club.
  get_entitlements: (answer) => ({ club: false, clubExpiresAt: null, ...answer }),
};

function isFields(data: unknown): data is Fields {
  return typeof data === 'object' && data !== null && !Array.isArray(data);
}

/**
 * Calls `fn(p jsonb)` as `supabase.rpc(name, { p })` (docs/API.md §1). The payload and the answer
 * are validated with the `@bokstavsjakt/protocol` schema for that RPC: the payload strictly
 * (NFR-SEC-9), the answer tolerantly (unknown keys a newer server adds are dropped, BJ-379); every
 * failure becomes an `ApiError` with a typed code.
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
  const upgrade = OLDER_SERVER[name];
  const answer = upgrade && isFields(response.data) ? upgrade(response.data) : response.data;
  const parsed = safeParseTolerant(schemas.response, answer);
  if (!parsed.success) throw new ApiError('invalid_response', `${name}: ${parsed.error.message}`);
  return parsed.data as RpcResponse<N>;
}
