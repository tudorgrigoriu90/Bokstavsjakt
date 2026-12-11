import { Platform } from 'react-native';

import { openExternal } from './openExternal';

/**
 * A Google search for an answer in the review (BJ-417): the category and the word, with the room
 * language as the interface language (`hl`), so a player can check an answer they doubt.
 */
export function googleSearchUrl(category: string, word: string, language: string): string {
  const q = encodeURIComponent(`${category} ${word}`.trim());
  return `https://www.google.com/search?q=${q}&hl=${encodeURIComponent(language)}`;
}

/**
 * Opens a link without leaving the game: always a new tab on the web (never this one, and the
 * new page gets no handle on the game), the browser on a phone.
 */
export function openInNewTab(url: string): void {
  if (Platform.OS === 'web') {
    (globalThis as { open?: (u: string, target: string, features: string) => unknown }).open?.(
      url,
      '_blank',
      'noopener,noreferrer',
    );
    return;
  }
  void openExternal(url);
}
