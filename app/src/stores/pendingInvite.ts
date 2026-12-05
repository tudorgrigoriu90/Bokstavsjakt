import { create } from 'zustand';

export interface PendingInviteState {
  /** Room code from an invite link that arrived before onboarding was done (BJ-141). */
  code: string | null;
  remember: (code: string) => void;
  clear: () => void;
}

/**
 * Holds an invite across first-launch onboarding, in memory only: onboarding runs in the same
 * app session, and a stale invite should not surface days later.
 */
export const usePendingInvite = create<PendingInviteState>()((set) => ({
  code: null,
  remember: (code) => set({ code }),
  clear: () => set({ code: null }),
}));
