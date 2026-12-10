import { fakeSupabase, resetStores } from '../../test/utils';
import { getDaily, getDailyLeaderboard } from './daily';

afterEach(resetStores);

describe('daily API (BJ-361)', () => {
  it('asks for Sweden unless told the country', async () => {
    const { rpc } = fakeSupabase({
      get_daily: () => ({
        date: '2026-12-09',
        letter: 'R',
        categories: ['Stad', 'Land', 'Djur'].map((name) => ({
          id: null,
          name,
          custom: true,
          dict: null,
        })),
        played: false,
      }),
      get_daily_leaderboard: () => ({ top: [], me: null, friends: [], final: true }),
    });
    await getDaily();
    await getDaily('ro');
    await getDaily('ro', true);
    await getDailyLeaderboard('2026-12-09');
    expect(rpc.mock.calls.map((c) => c.slice(0, 2))).toEqual([
      ['get_daily', { p: { lang: 'sv' } }],
      ['get_daily', { p: { lang: 'ro' } }],
      ['get_daily', { p: { lang: 'ro', start: true } }],
      ['get_daily_leaderboard', { p: { date: '2026-12-09', lang: 'sv' } }],
    ]);
  });
});
