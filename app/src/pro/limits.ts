import {
  FREE_CUSTOM_CATEGORY_LIMIT,
  FREE_MAX_PLAYERS,
  PRO_MAX_PLAYERS,
} from '@bokstavsjakt/game-core';

import { useEntitlements, type Entitlements } from '../stores/entitlements';

/**
 * What the UI offers (FR-121). Only a reflection of `get_entitlements`: the server enforces the
 * same limits and answers `pro_required` to a forged request (BJ-150, BJ-202, BJ-206).
 */
export interface Limits {
  maxPlayers: number;
  /** null = unlimited. */
  customCategories: number | null;
  savedSets: boolean;
  extendedStats: boolean;
  permanentSeasonal: boolean;
}

export function limitsFor({ pro }: Pick<Entitlements, 'pro'>): Limits {
  return {
    maxPlayers: pro ? PRO_MAX_PLAYERS : FREE_MAX_PLAYERS,
    customCategories: pro ? null : FREE_CUSTOM_CATEGORY_LIMIT,
    savedSets: pro,
    extendedStats: pro,
    permanentSeasonal: pro,
  };
}

export function useLimits(): Limits {
  return limitsFor({ pro: useEntitlements((s) => s.pro) });
}
