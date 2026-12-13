import type { RoomState } from '@bokstavsjakt/game-core';
import { Platform } from 'react-native';

/**
 * Screens where a calm Pro note may appear (FR-124, OQ-25, docs/design/README.md). Category
 * picker and profile are included because their limit notes are specified there (OQ-45).
 */
export const UPSELL_SCREENS = [
  'home',
  'settings',
  'store',
  'createRoom',
  'categoryPicker',
  'profile',
  'joinError',
  'passPlay',
] as const;
export type UpsellScreen = (typeof UPSELL_SCREENS)[number];

export type UpsellWhere = { screen: UpsellScreen } | { room: RoomState };

/**
 * The single guard for every upsell surface: never during play, validation or on the podium.
 * Inside a room only the LOBBY allows a note (room full for a free host); every state from
 * LETTER_REVEAL to GAME_OVER, and CLOSED, does not.
 */
export function canShowUpsell(where: UpsellWhere): boolean {
  if ('room' in where) return where.room === 'LOBBY';
  return UPSELL_SCREENS.includes(where.screen);
}

/**
 * Store purchases exist only in the Android/iOS apps. The browser game (BJ-282, FR-142) never
 * sells: where a Pro note or a buy button would be, it shows a calm "Ladda ner appen".
 */
export function purchasesAvailable(os: string = Platform.OS): boolean {
  return os !== 'web';
}
