import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { create } from 'zustand';

type RoundResult = NonNullable<RoomSnapshot['results']>[number];

/**
 * The round results seen during the current game, for "Visa omgång för omgång" on the podium
 * (docs/design/12). The server sends only the latest RoundResult (bounded payloads), so the
 * client keeps each one as it arrives. In memory only: after an app restart the list holds the
 * rounds seen since.
 */
interface GameHistoryState {
  roomId: string | null;
  rounds: RoundResult[];
  record: (roomId: string, result: RoundResult) => void;
  reset: () => void;
}

export const useGameHistory = create<GameHistoryState>()((set, get) => ({
  roomId: null,
  rounds: [],
  record: (roomId, result) => {
    const s = get();
    const rounds = s.roomId === roomId ? s.rounds : [];
    // A new game (rematch) starts again at round 1.
    const kept = rounds.filter((r) => r.roundNumber < result.roundNumber);
    set({ roomId, rounds: [...kept, result] });
  },
  reset: () => set({ roomId: null, rounds: [] }),
}));
