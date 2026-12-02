import type { ZodType } from 'zod';

import { ApiError, toApiError } from './errors';
import { getSupabase } from './supabase';

export interface RpcSchemas<P, R> {
  /** Validates the payload before sending (unknown keys rejected, NFR-SEC-9). */
  payload: ZodType<P>;
  /** Validates the server's answer. */
  result: ZodType<R>;
}

/**
 * Calls `fn(p jsonb)` as `supabase.rpc(name, { p })` (docs/API.md §1). Both directions are
 * schema-validated; every failure becomes an `ApiError` with a typed code.
 */
export async function callRpc<P, R>(
  name: string,
  payload: P,
  schemas: RpcSchemas<P, R>,
): Promise<R> {
  const checked = schemas.payload.safeParse(payload);
  if (!checked.success) throw new ApiError('invalid_payload', checked.error.message);
  let response: { data: unknown; error: unknown };
  try {
    response = await getSupabase().rpc(name, { p: checked.data });
  } catch (err) {
    throw toApiError(err);
  }
  if (response.error) throw toApiError(response.error);
  const parsed = schemas.result.safeParse(response.data);
  if (!parsed.success) throw new ApiError('invalid_response', `${name}: ${parsed.error.message}`);
  return parsed.data;
}
