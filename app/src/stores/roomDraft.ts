import { defaultSettings, type RoomSettings } from '@bokstavsjakt/game-core';
import { create } from 'zustand';

/**
 * The room settings being edited on Create room (03) and the category picker (04), shared so
 * the picker route can change the categories of the same draft. Not persisted.
 */
export interface RoomDraftState {
  settings: RoomSettings;
  passwordOn: boolean;
  password: string;
  update: (patch: Partial<RoomSettings>) => void;
  setPassword: (patch: { passwordOn?: boolean; password?: string }) => void;
  reset: () => void;
}

const initial = () => ({ settings: defaultSettings('sv'), passwordOn: false, password: '' });

export const useRoomDraft = create<RoomDraftState>()((set) => ({
  ...initial(),
  update: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setPassword: (patch) => set(patch),
  reset: () => set(initial()),
}));
