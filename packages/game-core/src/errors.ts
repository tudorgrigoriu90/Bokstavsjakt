/**
 * Error codes of the client ↔ server contract (`docs/API.md` §5). The server raises exactly these
 * strings; `packages/protocol` builds its zod enum from this list.
 */
export const ERROR_CODES = [
  'invalid_payload',
  'not_authenticated',
  'banned',
  'rate_limited',
  'invalid_settings',
  'invalid_nickname',
  'invalid_avatar',
  'profanity',
  'pro_required',
  'club_required',
  'pack_required',
  'custom_category_limit',
  'set_limit',
  'room_not_found',
  'room_closed',
  'room_full',
  'password_required',
  'wrong_password',
  'kicked',
  'blocked',
  'not_member',
  'not_host',
  'cannot_kick_self',
  'wrong_state',
  'not_enough_players',
  'stop_not_allowed',
  'too_late',
  'answers_hidden',
  'override_disabled',
  'chat_off',
  'phrases_only',
  'chat_muted',
  'already_played',
  'wrong_day',
  'update_required',
  'feature_disabled',
  'age_required',
  'league_not_found',
  'league_full',
  'league_limit',
  'friend_not_allowed',
  'friend_limit',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** An error carrying an API error code (and, for settings, the offending field path). */
export class GameCoreError extends Error {
  readonly code: ErrorCode;
  readonly path: string | null;

  constructor(code: ErrorCode, path: string | null = null) {
    super(path === null ? code : `${code}: ${path}`);
    this.name = 'GameCoreError';
    this.code = code;
    this.path = path;
  }
}
