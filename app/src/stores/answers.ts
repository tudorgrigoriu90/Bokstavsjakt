import { create } from 'zustand';

/**
 * The player's answers for the running round (docs/design/08). One string per category, kept
 * exactly as typed (no filtering while typing, NFR-COMP-3). Fields subscribe to their own index
 * so a keystroke re-renders one input only (NFR-PERF-3).
 */
export interface AnswersState {
  roomId: string | null;
  roundId: string | null;
  answers: string[];
  /** Opens the round's answer sheet; keeps the answers when it is the same round. */
  start: (roomId: string, roundId: string, count: number) => void;
  setAnswer: (index: number, value: string) => void;
  reset: () => void;
}

const empty = { roomId: null, roundId: null, answers: [] as string[] };

export const useAnswers = create<AnswersState>()((set, get) => ({
  ...empty,
  start: (roomId, roundId, count) => {
    const s = get();
    if (s.roomId === roomId && s.roundId === roundId && s.answers.length === count) return;
    set({ roomId, roundId, answers: Array.from({ length: count }, () => '') });
  },
  setAnswer: (index, value) =>
    set((s) =>
      index < 0 || index >= s.answers.length || s.answers[index] === value
        ? s
        : { answers: s.answers.map((a, i) => (i === index ? value : a)) },
    ),
  reset: () => set(empty),
}));

/** Non-empty answers (whitespace only counts as empty, like the server). */
export function filledCount(answers: readonly string[]): number {
  return answers.filter((a) => a.trim() !== '').length;
}
