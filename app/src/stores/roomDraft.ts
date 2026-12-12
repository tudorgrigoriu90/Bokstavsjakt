import { defaultCategoryIds, getCategoryLibrary, labelIn } from '@bokstavsjakt/content';
import { defaultSettings, type Category, type RoomSettings } from '@bokstavsjakt/game-core';
import { create } from 'zustand';

import type { GameLanguage } from '@/countries';
import { useSettings } from './settings';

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

/**
 * The country's default categories with their room-language names, as the server's
 * `bj.default_settings` has them (Swedish: the 8 classics; Romanian: Oraș, Țară, …).
 */
export function defaultRoomSettings(lang: GameLanguage): RoomSettings {
  const library = new Map(getCategoryLibrary(lang).map((c) => [c.id, c]));
  const categories = defaultCategoryIds(lang).flatMap((id): Category[] => {
    const c = library.get(id);
    return c ? [{ id, name: labelIn(c.name, lang), custom: false, dict: c.dict }] : [];
  });
  return { ...defaultSettings(lang), categories };
}

/** A new room is played in the game country's language (OQ-70). */
const initial = () => ({
  settings: defaultRoomSettings(useSettings.getState().gameLanguage),
  passwordOn: false,
  password: '',
});

export const useRoomDraft = create<RoomDraftState>()((set) => ({
  ...initial(),
  update: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setPassword: (patch) => set(patch),
  reset: () => set(initial()),
}));
