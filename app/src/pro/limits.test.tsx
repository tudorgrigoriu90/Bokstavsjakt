import {
  FREE_CUSTOM_CATEGORY_LIMIT,
  FREE_MAX_PLAYERS,
  PRO_MAX_PLAYERS,
} from '@bokstavsjakt/game-core';
import { renderHook } from '@testing-library/react-native';
import { act } from 'react';

import { resetEntitlementsForTests, useEntitlements } from '../stores/entitlements';
import { limitsFor, useLimits } from './limits';

afterEach(() => resetEntitlementsForTests());

describe('limitsFor', () => {
  it('free players get the free limits', () => {
    expect(limitsFor({ pro: false })).toEqual({
      maxPlayers: FREE_MAX_PLAYERS,
      customCategories: FREE_CUSTOM_CATEGORY_LIMIT,
      savedSets: false,
      extendedStats: false,
      permanentSeasonal: false,
    });
  });

  it('Pro unlocks 50 players, unlimited custom categories, sets, stats and seasonal sets', () => {
    expect(limitsFor({ pro: true })).toEqual({
      maxPlayers: PRO_MAX_PLAYERS,
      customCategories: null,
      savedSets: true,
      extendedStats: true,
      permanentSeasonal: true,
    });
  });
});

describe('useLimits', () => {
  it('follows get_entitlements', async () => {
    const { result } = await renderHook(() => useLimits());
    expect(result.current.maxPlayers).toBe(FREE_MAX_PLAYERS);
    await act(async () => useEntitlements.setState({ pro: true }));
    expect(result.current.maxPlayers).toBe(PRO_MAX_PLAYERS);
  });
});
