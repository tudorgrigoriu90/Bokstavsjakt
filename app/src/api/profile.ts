import type { RpcRequest, RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type Profile = RpcResponse<'ensure_profile'>;
export type UpdateProfile = RpcRequest<'update_profile'>;

/** Creates (or returns) the caller's profile row. Idempotent. */
export function ensureProfile(): Promise<Profile> {
  return callRpc('ensure_profile', {});
}

/** Errors: `invalid_nickname`, `profanity`, `invalid_avatar`. */
export function updateProfile(patch: UpdateProfile): Promise<Profile> {
  return callRpc('update_profile', patch);
}
