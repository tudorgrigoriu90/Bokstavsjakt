import type { RoomLanguage } from '@bokstavsjakt/game-core';
import type { RpcRequest, RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

export type DailyChallenge = RpcResponse<'get_daily'>;
export type DailyResult = RpcResponse<'submit_daily'>;

/**
 * Today's letter and categories in a game country (its own local day, OQ-70), plus my result if
 * I already played there. `start` records that the 90 s begin now (BJ-405): a submission more
 * than 100 s later is refused with `too_late`.
 */
export function getDaily(
  lang: RoomLanguage = DEFAULT_GAME_LANGUAGE,
  start = false,
): Promise<DailyChallenge> {
  return callRpc('get_daily', start ? { lang, start } : { lang });
}

/**
 * One attempt per day (FR-070). The same idempotencyKey returns the stored result, also after
 * midnight, so an offline retry is safe. Errors: `already_played`, `wrong_day`, `too_late`,
 * `wrong_state` (never started).
 */
export function submitDaily(req: RpcRequest<'submit_daily'>): Promise<DailyResult> {
  return callRpc('submit_daily', req);
}

export type DailyLeaderboard = RpcResponse<'get_daily_leaderboard'>;
export type LeaderboardRow = DailyLeaderboard['top'][number];

/** Top 100, my own rank (also outside the top) and opted-in friends for a day (FR-072). */
export function getDailyLeaderboard(
  date: string,
  lang: RoomLanguage = DEFAULT_GAME_LANGUAGE,
): Promise<DailyLeaderboard> {
  return callRpc('get_daily_leaderboard', { date, lang });
}
