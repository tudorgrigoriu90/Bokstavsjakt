import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The random analytics id (ADR-0008): created when the player consents, deleted when consent is
 * withdrawn. Never the Supabase user id, and kept out of the server-synced settings.
 */
export interface AnalyticsIdState {
  id: string | null;
  setId: (id: string | null) => void;
}

export const useAnalyticsId = create<AnalyticsIdState>()(
  persist(
    (set) => ({
      id: null,
      setId: (id) => set({ id }),
    }),
    {
      name: 'bj.analytics.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ id }) => ({ id }),
    },
  ),
);

/** RFC 4122 v4 id from `crypto.getRandomValues` (or Math.random where unavailable). */
export function randomId(random: (bytes: Uint8Array) => void = fillRandom): string {
  const b = new Uint8Array(16);
  random(b);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function fillRandom(bytes: Uint8Array): void {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return;
  }
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
}
