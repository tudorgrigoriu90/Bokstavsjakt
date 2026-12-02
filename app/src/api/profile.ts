import { z } from 'zod';

import { callRpc } from './rpc';

// Schemas mirror docs/API.md §2 `Profile`. Replace with @bokstavsjakt/protocol schemas when that
// package lands (BJ-113); the shapes are identical.
export const profileSchema = z.strictObject({
  userId: z.string().min(1),
  nickname: z.string(),
  avatar: z.string(),
  ageConfirmed: z.boolean(),
  showProBadge: z.boolean(),
  settings: z.record(z.string(), z.unknown()),
});
export type Profile = z.infer<typeof profileSchema>;

const emptyPayload = z.strictObject({});

export const updateProfilePayload = z.strictObject({
  nickname: z.string().optional(),
  avatar: z.string().optional(),
  ageConfirmed: z.boolean().optional(),
  showProBadge: z.boolean().optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});
export type UpdateProfile = z.infer<typeof updateProfilePayload>;

/** Creates (or returns) the caller's profile row. Idempotent. */
export function ensureProfile(): Promise<Profile> {
  return callRpc('ensure_profile', {}, { payload: emptyPayload, result: profileSchema });
}

/** Errors: `invalid_nickname`, `profanity`, `invalid_avatar`. */
export function updateProfile(patch: UpdateProfile): Promise<Profile> {
  return callRpc('update_profile', patch, { payload: updateProfilePayload, result: profileSchema });
}
