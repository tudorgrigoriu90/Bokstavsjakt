/** Nickname rules (FR-002): 2–16 characters (code points) after trimming. The server re-checks. */
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;

/** Trims and collapses inner whitespace; never folds å/ä/ö. */
export function cleanNickname(raw: string): string {
  return raw.trim().replace(/\s+/gu, ' ');
}

export function nicknameLength(raw: string): number {
  return [...cleanNickname(raw)].length;
}

export function isValidNickname(raw: string): boolean {
  const n = nicknameLength(raw);
  return n >= NICKNAME_MIN && n <= NICKNAME_MAX;
}
