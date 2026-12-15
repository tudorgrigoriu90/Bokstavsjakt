import { renderHook } from '@testing-library/react-native';

import { resetStores } from '../../test/utils';
import { useDailyStatus } from './dailyStatus';
import { PROGRESS_DEFAULTS, useIsNewPlayer, useProgress } from './progress';
import { useRecentRooms } from './recentRooms';

afterEach(() => {
  resetStores();
  useRecentRooms.setState({ rooms: [] });
  useDailyStatus.setState({
    byLang: { sv: { lastPlayedDate: null, streak: 0 }, ro: { lastPlayedDate: null, streak: 0 } },
  });
});

describe('progress (BJ-481)', () => {
  it('counts finished games and remembers the layout tip', () => {
    useProgress.setState(PROGRESS_DEFAULTS);
    useProgress.getState().finishGame();
    useProgress.getState().finishGame();
    useProgress.getState().markLayoutTip();
    expect(useProgress.getState()).toMatchObject({ gamesFinished: 2, layoutTipShown: true });
  });

  it('a fresh device is a new player', async () => {
    expect((await renderHook(() => useIsNewPlayer())).result.current).toBe(true);
  });

  it('a recent room or a daily result from an older build means the player has played', async () => {
    useRecentRooms.setState({ rooms: [{ code: 'KX7P2M', hostName: 'Saga', at: 1 }] });
    expect((await renderHook(() => useIsNewPlayer())).result.current).toBe(false);
    useRecentRooms.setState({ rooms: [] });
    useDailyStatus.setState({ byLang: { ro: { lastPlayedDate: '2026-12-01', streak: 1 } } });
    expect((await renderHook(() => useIsNewPlayer())).result.current).toBe(false);
  });
});
