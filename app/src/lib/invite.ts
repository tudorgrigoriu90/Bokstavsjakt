import {
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '@bokstavsjakt/game-core';

export interface CodeInput {
  /** Up to 6 characters from the room code alphabet, upper-cased. */
  code: string;
  /** True when characters outside the alphabet (0 O 1 I L, symbols) were dropped. */
  rejected: boolean;
}

/**
 * Tidies typed or pasted text for the 6-character code field (FR-021, BJ-157): upper-cases,
 * drops spaces and dashes, and drops (but reports) characters the codes never use. A pasted
 * invite link is reduced to its code.
 */
export function filterCodeInput(text: string): CodeInput {
  const fromLink = codeFromInvite(text);
  if (fromLink && text.includes('/')) return { code: fromLink, rejected: false };
  const tidy = normalizeRoomCode(text);
  const kept = [...tidy].filter((ch) => ROOM_CODE_ALPHABET.includes(ch)).join('');
  return { code: kept.slice(0, ROOM_CODE_LENGTH), rejected: kept.length !== tidy.length };
}

/**
 * The room code in an invite: a bare code, `kubi://r/<CODE>` (or the old `bokstavsjakt://`), `https://…/r/<CODE>` or the
 * Pages fallback `…/r/?code=<CODE>` (web/assets/join.js). Null when there is no valid code.
 */
export function codeFromInvite(text: string): string | null {
  const trimmed = text.trim();
  const fromPath = /\/r\/([^/?#\s]+)\/?(?:[?#].*)?$/u.exec(trimmed)?.[1];
  const fromQuery = /[?&]code=([^&#\s]+)/u.exec(trimmed)?.[1];
  const raw = fromPath ?? fromQuery ?? trimmed;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const code = normalizeRoomCode(decoded);
  return isValidRoomCode(code) ? code : null;
}
