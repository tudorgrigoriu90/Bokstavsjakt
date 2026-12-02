import type { RandomInt } from './letterDraw';

/** A–Z and 2–9 without the look-alikes 0/O, 1/I and L: 31 characters (FR-021). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

const VALID_CODE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`, 'u');

/**
 * A random 6-character join code. Pass a cryptographic `RandomInt` in production; uniqueness among
 * open rooms is checked by the server.
 */
export function generateRoomCode(rng: RandomInt): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = rng(ROOM_CODE_ALPHABET.length);
    const char = ROOM_CODE_ALPHABET[index];
    if (!Number.isInteger(index) || char === undefined) {
      throw new RangeError(`rng returned ${index} for n = ${ROOM_CODE_ALPHABET.length}`);
    }
    code += char;
  }
  return code;
}

/** Tidies typed input: upper-case, spaces and dashes removed. The result may still be invalid. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/gu, '');
}

/** True for exactly 6 characters from the room code alphabet. */
export function isValidRoomCode(code: string): boolean {
  return VALID_CODE.test(code);
}
