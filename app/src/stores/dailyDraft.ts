import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { randomId } from './analyticsId';

/** The daily challenge's answering time (OQ-11). */
export const DAILY_SECONDS = 90;

export interface DailyDraft {
  /** Europe/Stockholm day, YYYY-MM-DD. */
  date: string;
  answers: string[];
  /** Sent with submit_daily so a retry after a lost response returns the same result. */
  idempotencyKey: string;
  /** Absolute end of the 90 s (ms): leaving and coming back does not pause the clock. */
  deadline: number;
}

export interface DailyDraftState {
  draft: DailyDraft | null;
  /** Starts today's attempt, or returns the one already started for that date. */
  start: (date: string, fields: number, now: number) => DailyDraft;
  setAnswers: (answers: string[]) => void;
  clear: () => void;
}

export const DAILY_DRAFT_STORAGE_KEY = 'bj.dailyDraft.v1';

/**
 * Answers of the running daily attempt, persisted like room rounds (BJ-213 AC1) so a crash,
 * a closed app or a lost connection never loses them.
 */
export const useDailyDraft = create<DailyDraftState>()(
  persist(
    (set, get) => ({
      draft: null,
      start: (date, fields, now) => {
        const existing = get().draft;
        if (existing?.date === date) return existing;
        const draft: DailyDraft = {
          date,
          answers: Array.from({ length: fields }, () => ''),
          idempotencyKey: randomId(),
          deadline: now + DAILY_SECONDS * 1000,
        };
        set({ draft });
        return draft;
      },
      setAnswers: (answers) => {
        const { draft } = get();
        if (draft) set({ draft: { ...draft, answers } });
      },
      clear: () => set({ draft: null }),
    }),
    {
      name: DAILY_DRAFT_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ draft }) => ({ draft }),
    },
  ),
);
