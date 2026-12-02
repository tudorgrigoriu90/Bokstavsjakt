import { deepFreeze, type Label } from './types';

/**
 * Original "Folkkonst" avatar set (PRD §9.2, FR-002, BJ-132). Drawn for this project from simple
 * circles and paths in the design-token palette with Tjära outlines; no copied kurbits or
 * maker-specific Dala horses. Licence: original work owned by the project (docs/LICENSES.md).
 */
export interface Avatar {
  /** Stable id stored in `profiles.avatar` and validated by the server (BJ-131). */
  readonly id: string;
  /** Accessibility label (sv is the default UI language). */
  readonly label: Label;
  /** Self-contained SVG markup, viewBox 0 0 64 64. */
  readonly svg: string;
}

/** Design tokens (PRD §9.2). Avatars use only these colours. */
export const AVATAR_PALETTE = {
  dalarod: '#B3261E',
  allmogebla: '#234E8C',
  vete: '#F2C14E',
  lov: '#3F7D3A',
  linne: '#F7F1E6',
  tjara: '#2A1E17',
} as const;

const { dalarod: R, allmogebla: B, vete: V, lov: L, linne: N, tjara: T } = AVATAR_PALETTE;

function svg(bg: string, inner: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<circle cx="32" cy="32" r="30" fill="${bg}" stroke="${T}" stroke-width="2.5"/>` +
    `<g stroke="${T}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">` +
    inner +
    `</g></svg>`
  );
}

const c = (cx: number, cy: number, r: number, fill: string): string =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const e = (cx: number, cy: number, rx: number, ry: number, fill: string): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const p = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
/** An eye: a small Tjära dot without outline. */
const eye = (cx: number, cy: number): string =>
  `<circle cx="${cx}" cy="${cy}" r="1.8" fill="${T}" stroke="none"/>`;
/** A four-petal folk flower. */
const flower = (cx: number, cy: number, r: number, petal: string, heart: string): string =>
  c(cx - r, cy, r, petal) +
  c(cx + r, cy, r, petal) +
  c(cx, cy - r, r, petal) +
  c(cx, cy + r, r, petal) +
  c(cx, cy, r * 0.8, heart);
/** A pointed leaf from (x1,y1) to (x2,y2). */
const leaf = (x1: number, y1: number, x2: number, y2: number): string => {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = (y2 - y1) / 3;
  const dy = (x1 - x2) / 3;
  return p(
    `M${x1} ${y1} Q${mx + dx} ${my + dy} ${x2} ${y2} Q${mx - dx} ${my - dy} ${x1} ${y1}Z`,
    L,
  );
};

type Row = readonly [string, string, string];

const ROWS: readonly Row[] = [
  [
    'Älg med blomkrans',
    'Moose with a flower wreath',
    svg(
      V,
      p('M22 27C15 25 11 19 13 12L17 16L18 10L22 15L24 10L26 19Z', N) +
        p('M42 27C49 25 53 19 51 12L47 16L46 10L42 15L40 10L38 19Z', N) +
        e(32, 38, 11, 14, R) +
        e(32, 47, 7, 5, N) +
        eye(27, 34) +
        eye(37, 34) +
        flower(25, 25, 2.2, N, B) +
        flower(32, 23, 2.2, N, L) +
        flower(39, 25, 2.2, N, B),
    ),
  ],
  [
    'Räv med blå halsduk',
    'Fox with a blue scarf',
    svg(
      L,
      p('M18 14L26 24L38 24L46 14L48 30C48 40 40 46 32 46C24 46 16 40 16 30Z', R) +
        p('M22 34C26 38 30 40 32 44C34 40 38 38 42 34C40 42 36 46 32 46C28 46 24 42 22 34Z', N) +
        eye(26, 31) +
        eye(38, 31) +
        c(32, 42, 1.8, T) +
        p('M20 48Q32 54 44 48L44 53Q32 58 20 53Z', B),
    ),
  ],
  [
    'Uggla på gren',
    'Owl on a branch',
    svg(
      B,
      p('M10 50L54 50', 'none') +
        p('M20 18L24 24L40 24L44 18L46 40C46 48 40 52 32 52C24 52 18 48 18 40Z', V) +
        c(26, 31, 5, N) +
        c(38, 31, 5, N) +
        eye(26, 31) +
        eye(38, 31) +
        p('M30 36L34 36L32 40Z', R) +
        p('M24 44Q28 42 32 44Q36 42 40 44', 'none') +
        leaf(46, 50, 54, 44),
    ),
  ],
  [
    'Igelkott med äpple',
    'Hedgehog with an apple',
    svg(
      V,
      p(
        'M12 44L14 36L10 32L16 28L14 22L20 22L22 16L28 20L32 14L36 20L42 18L42 26L50 30L44 44Z',
        T,
      ) +
        p('M40 30C48 30 54 38 54 44L38 44Z', N) +
        eye(46, 37) +
        c(54, 43, 1.6, T) +
        c(24, 44, 7, R) +
        leaf(24, 37, 29, 32),
    ),
  ],
  [
    'Tupp med röd kam',
    'Rooster with a red comb',
    svg(
      N,
      p('M30 18Q32 10 35 16Q38 10 40 17Q44 13 43 21Z', R) +
        p(
          'M30 20C40 18 44 26 42 34C46 32 52 26 52 18C58 26 56 42 46 48C38 52 28 50 24 42C20 34 22 24 30 20Z',
          B,
        ) +
        p('M28 26L22 29L28 31Z', V) +
        eye(33, 26) +
        p('M28 30Q27 36 31 35', R) +
        flower(36, 40, 2.5, V, R) +
        p('M32 50L30 56M38 50L40 56', 'none'),
    ),
  ],
  [
    'Prickig katt',
    'Spotted cat',
    svg(
      R,
      p('M18 14L26 22L38 22L46 14L48 34C48 44 40 50 32 50C24 50 16 44 16 34Z', N) +
        c(24, 40, 2.5, B) +
        c(41, 40, 2, B) +
        c(36, 46, 1.6, B) +
        eye(26, 32) +
        eye(38, 32) +
        p('M30 37L34 37L32 40Z', R) +
        p('M22 40L12 38M22 43L12 45M42 40L52 38M42 43L52 45', 'none'),
    ),
  ],
  [
    'Björn med hjärta',
    'Bear with a heart',
    svg(
      L,
      c(20, 20, 6, R) +
        c(44, 20, 6, R) +
        c(32, 34, 16, R) +
        e(32, 41, 7, 5, N) +
        eye(26, 31) +
        eye(38, 31) +
        c(32, 39, 2, T) +
        p('M32 58C24 52 22 48 26 46C28 45 31 46 32 48C33 46 36 45 38 46C42 48 40 52 32 58Z', V),
    ),
  ],
  [
    'Hare i gräset',
    'Hare in the grass',
    svg(
      V,
      e(25, 16, 4, 11, N) +
        e(37, 16, 4, 11, N) +
        e(31, 36, 13, 12, N) +
        eye(26, 34) +
        eye(36, 34) +
        c(31, 40, 1.8, R) +
        leaf(12, 52, 18, 40) +
        leaf(20, 54, 24, 44) +
        leaf(44, 54, 40, 44) +
        leaf(52, 52, 46, 40),
    ),
  ],
  [
    'Fisk med fjäll',
    'Fish with scales',
    svg(
      N,
      p('M10 32C18 20 36 18 46 32C36 46 18 44 10 32Z', B) +
        p('M46 32L56 22L54 32L56 42Z', R) +
        eye(18, 30) +
        p('M24 26Q28 30 24 34M30 24Q34 30 30 38M36 26Q40 30 36 36', 'none') +
        c(28, 50, 2, V) +
        c(36, 54, 1.5, V),
    ),
  ],
  [
    'Fågel på kvist',
    'Bird on a twig',
    svg(
      B,
      p('M10 46L54 46', 'none') +
        leaf(46, 46, 54, 38) +
        p(
          'M18 34C18 24 26 18 34 20C40 22 42 28 42 32L52 28L46 38C42 44 30 46 22 42C19 40 18 37 18 34Z',
          R,
        ) +
        p('M18 30L12 32L18 34Z', V) +
        eye(24, 28) +
        p('M28 34Q34 30 40 36Q34 40 28 34Z', V),
    ),
  ],
  [
    'Get med bjällra',
    'Goat with a bell',
    svg(
      R,
      p('M24 22Q16 12 20 8Q22 14 28 18Z', V) +
        p('M40 22Q48 12 44 8Q42 14 36 18Z', V) +
        p('M22 22L42 22L40 42Q32 50 24 42Z', N) +
        p('M28 46L32 54L36 46Z', N) +
        eye(27, 30) +
        eye(37, 30) +
        c(32, 56, 3, V),
    ),
  ],
  [
    'Tomte med röd luva',
    'Gnome with a red cap',
    svg(
      B,
      p('M16 34L32 8L48 34Z', R) +
        c(32, 40, 10, N) +
        p('M20 40Q32 64 44 40Q40 48 32 48Q24 48 20 40Z', N) +
        e(32, 40, 4, 3, R) +
        eye(27, 37) +
        eye(37, 37),
    ),
  ],
  [
    'Midsommarkrans',
    'Midsummer wreath',
    svg(
      N,
      `<circle cx="32" cy="32" r="16" fill="none" stroke="${L}" stroke-width="5"/>` +
        flower(32, 16, 3, R, V) +
        flower(48, 32, 3, B, V) +
        flower(32, 48, 3, R, V) +
        flower(16, 32, 3, V, R) +
        leaf(41, 19, 45, 23) +
        leaf(19, 41, 23, 45),
    ),
  ],
  [
    'Halmstjärna',
    'Straw star',
    svg(
      R,
      p('M32 8L32 56M8 32L56 32M15 15L49 49M49 15L15 49', 'none') +
        `<path d="M32 8L32 56M8 32L56 32M15 15L49 49M49 15L15 49" fill="none" stroke="${V}" stroke-width="3"/>` +
        p('M32 20L44 32L32 44L20 32Z', V) +
        c(32, 32, 3, R),
    ),
  ],
  [
    'Solros',
    'Sunflower',
    svg(
      B,
      p('M32 40L32 58', 'none') +
        leaf(32, 52, 42, 46) +
        flower(32, 26, 7, V, R) +
        flower(32, 26, 4, V, R) +
        c(32, 26, 5, T),
    ),
  ],
  [
    'Tulpan',
    'Tulip',
    svg(
      V,
      p('M32 36L32 58', 'none') +
        leaf(32, 54, 20, 40) +
        leaf(32, 50, 44, 38) +
        p('M22 18L27 24L32 14L37 24L42 18L42 30Q32 42 22 30Z', R),
    ),
  ],
  [
    'Hjärta med löv',
    'Heart with leaves',
    svg(
      L,
      p('M32 50C18 40 14 32 18 24C22 18 30 20 32 26C34 20 42 18 46 24C50 32 46 40 32 50Z', R) +
        flower(32, 34, 2.5, N, V) +
        leaf(16, 18, 24, 12) +
        leaf(48, 18, 40, 12),
    ),
  ],
  [
    'Sol med ansikte',
    'Smiling sun',
    svg(
      B,
      p('M32 6L36 16L28 16ZM32 58L36 48L28 48ZM6 32L16 28L16 36ZM58 32L48 28L48 36Z', V) +
        p('M14 14L22 18L18 22ZM50 50L42 46L46 42ZM50 14L46 22L42 18ZM14 50L18 42L22 46Z', V) +
        c(32, 32, 13, V) +
        eye(27, 30) +
        eye(37, 30) +
        p('M26 36Q32 42 38 36', 'none') +
        c(24, 35, 2, R) +
        c(40, 35, 2, R),
    ),
  ],
  [
    'Måne och stjärnor',
    'Moon and stars',
    svg(
      B,
      p('M38 12C24 14 18 28 24 40C30 52 44 52 50 46C38 48 28 40 28 28C28 20 32 14 38 12Z', V) +
        p('M44 18L46 22L50 22L47 25L48 29L44 27L40 29L41 25L38 22L42 22Z', N) +
        p('M42 34L43 37L46 37L44 39L45 42L42 40L39 42L40 39L38 37L41 37Z', N),
    ),
  ],
  [
    'Gran med kulor',
    'Fir tree with baubles',
    svg(
      N,
      p('M32 8L44 24L38 24L48 38L40 38L52 52L12 52L24 38L16 38L26 24L20 24Z', L) +
        p('M28 52L36 52L36 58L28 58Z', R) +
        c(30, 22, 2, R) +
        c(36, 34, 2, V) +
        c(26, 44, 2, R) +
        c(40, 46, 2, V),
    ),
  ],
  [
    'Flugsvamp',
    'Toadstool',
    svg(
      L,
      p('M10 32C10 18 20 10 32 10C44 10 54 18 54 32Z', R) +
        p('M26 32L38 32L40 54L24 54Z', N) +
        c(22, 22, 3, N) +
        c(34, 17, 2.5, N) +
        c(44, 25, 3, N) +
        c(30, 27, 2, N),
    ),
  ],
  [
    'Snigel med blått hus',
    'Snail with a blue shell',
    svg(
      V,
      p('M8 48L48 48C52 48 54 44 52 40L48 30', 'none') +
        p('M8 48C8 44 12 42 18 42L50 42C54 42 56 46 52 48Z', N) +
        c(30, 32, 12, B) +
        p('M30 32m-6 0a6 6 0 1 1 6 6', 'none') +
        p('M50 42L52 30M54 42L58 32', 'none') +
        c(52, 29, 1.5, T) +
        c(58, 31, 1.5, T),
    ),
  ],
  [
    'Groda med krona',
    'Frog with a crown',
    svg(
      B,
      c(24, 26, 6, L) +
        c(40, 26, 6, L) +
        e(32, 40, 16, 12, L) +
        c(24, 26, 2.5, N) +
        c(40, 26, 2.5, N) +
        eye(24, 26) +
        eye(40, 26) +
        p('M24 42Q32 48 40 42', 'none') +
        p('M26 18L26 10L29 14L32 8L35 14L38 10L38 18Z', V),
    ),
  ],
  [
    'Säl på isflak',
    'Seal on an ice floe',
    svg(
      B,
      p('M8 50L56 50L52 56L12 56Z', N) +
        p('M14 48C14 36 22 22 36 22C44 22 48 28 48 34C48 42 40 48 30 48Z', N) +
        p('M44 44L54 40L50 48Z', N) +
        eye(38, 30) +
        eye(44, 31) +
        c(42, 35, 1.8, T) +
        p('M36 38L30 40M48 37L54 38', 'none'),
    ),
  ],
  [
    'Lamm med blomma',
    'Lamb with a flower',
    svg(
      L,
      c(22, 26, 7, N) +
        c(32, 22, 7, N) +
        c(42, 26, 7, N) +
        c(22, 38, 7, N) +
        c(42, 38, 7, N) +
        c(32, 42, 7, N) +
        e(32, 33, 8, 10, T) +
        c(29, 31, 1.5, N) +
        c(35, 31, 1.5, N) +
        flower(44, 18, 2.2, R, V),
    ),
  ],
  [
    'Kråka med nyckel',
    'Crow with a key',
    svg(
      V,
      p(
        'M16 38C16 26 24 18 34 18C42 18 46 24 46 30L56 34L46 36C44 44 36 50 26 50L14 54L18 46C16 44 16 41 16 38Z',
        B,
      ) +
        eye(38, 26) +
        p('M46 30L56 34L46 36Z', T) +
        p('M24 38Q32 34 38 40', 'none') +
        c(50, 46, 3, N) +
        p('M47 48L40 55M42 53L44 55', 'none'),
    ),
  ],
  [
    'Ekorre med kotte',
    'Squirrel with a pine cone',
    svg(
      N,
      p('M40 50C54 46 58 30 50 18C46 12 38 14 40 22C46 26 48 36 40 42Z', R) +
        e(28, 40, 10, 12, R) +
        c(26, 24, 8, R) +
        p('M20 18L22 10L26 17Z', R) +
        eye(24, 23) +
        e(30, 42, 4, 6, V),
    ),
  ],
  [
    'Fjäril',
    'Butterfly',
    svg(
      L,
      p('M32 30C24 14 10 14 12 26C13 34 22 34 32 32Z', V) +
        p('M32 30C40 14 54 14 52 26C51 34 42 34 32 32Z', V) +
        p('M32 34C24 36 16 42 20 48C24 52 30 44 32 36Z', R) +
        p('M32 34C40 36 48 42 44 48C40 52 34 44 32 36Z', R) +
        e(32, 34, 2.5, 12, T) +
        c(20, 25, 3, B) +
        c(44, 25, 3, B) +
        p('M31 22L27 14M33 22L37 14', 'none'),
    ),
  ],
];

export const AVATARS: readonly Avatar[] = deepFreeze(
  ROWS.map(([sv, en, markup], i) => ({
    id: `av${String(i + 1).padStart(2, '0')}`,
    label: { sv, en },
    svg: markup,
  })),
);

/** Ids accepted by `update_profile` (BJ-131 validates against this list). */
export const AVATAR_IDS: readonly string[] = Object.freeze(AVATARS.map((a) => a.id));

/** The avatar a new profile starts with. */
export const DEFAULT_AVATAR_ID = 'av01';

export function getAvatar(id: string): Avatar | undefined {
  return AVATARS.find((a) => a.id === id);
}
