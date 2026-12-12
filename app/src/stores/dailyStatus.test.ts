import AsyncStorage from '@react-native-async-storage/async-storage';

import { DAILY_STATUS_STORAGE_KEY, dailyOf, useDailyStatus } from './dailyStatus';

const EMPTY = { lastPlayedDate: null, streak: 0 };

afterEach(() => useDailyStatus.setState({ byLang: { sv: EMPTY, ro: EMPTY } }));

describe('daily status per country (BJ-358)', () => {
  it('keeps each country apart', () => {
    useDailyStatus.getState().setStatus('ro', { lastPlayedDate: '2026-12-09', streak: 3 });
    expect(useDailyStatus.getState().byLang).toEqual({
      sv: EMPTY,
      ro: { lastPlayedDate: '2026-12-09', streak: 3 },
    });
  });

  it('reads a country the stored status does not have yet as not played (BJ-425)', async () => {
    // Stored by a build that had fewer countries.
    await AsyncStorage.setItem(
      DAILY_STATUS_STORAGE_KEY,
      JSON.stringify({ state: { byLang: { sv: EMPTY } }, version: 1 }),
    );
    await useDailyStatus.persist.rehydrate();
    expect(dailyOf(useDailyStatus.getState().byLang, 'ro')).toEqual(EMPTY);
  });

  it('moves a status stored before BJ-358 to Sweden', async () => {
    await AsyncStorage.setItem(
      DAILY_STATUS_STORAGE_KEY,
      JSON.stringify({ state: { lastPlayedDate: '2026-12-01', streak: 4 }, version: 0 }),
    );
    await useDailyStatus.persist.rehydrate();
    expect(useDailyStatus.getState().byLang).toEqual({
      sv: { lastPlayedDate: '2026-12-01', streak: 4 },
      ro: EMPTY,
    });
    await AsyncStorage.setItem(DAILY_STATUS_STORAGE_KEY, JSON.stringify({ state: {}, version: 0 }));
    await useDailyStatus.persist.rehydrate();
    expect(useDailyStatus.getState().byLang.sv).toEqual(EMPTY);
  });

  it('loads the current shape as it is', async () => {
    const byLang = { sv: EMPTY, ro: { lastPlayedDate: '2026-12-02', streak: 1 } };
    await AsyncStorage.setItem(
      DAILY_STATUS_STORAGE_KEY,
      JSON.stringify({ state: { byLang }, version: 1 }),
    );
    await useDailyStatus.persist.rehydrate();
    expect(useDailyStatus.getState().byLang).toEqual(byLang);
  });
});
