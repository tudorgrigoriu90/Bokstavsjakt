import { AVATAR_PALETTE } from './avatars';

/**
 * Kubi, the letter cube mascot (BJ-339, OQ-62). Original artwork drawn for this project: a
 * rounded cube in a 3/4 view with a Dalaröd front, a wheat (Vete) top, an Allmogeblå side with a
 * small folk flower and a green sprout on top. The front face carries the character's face, or
 * stays blank (`letter`) so the app can put the round letter on it in the bundled display font.
 * Licence: original work owned by the project (docs/LICENSES.md, `mascot.kubi`).
 */
export const KUBI_POSES = ['idle', 'laugh', 'wink', 'letter'] as const;
export type KubiPose = (typeof KUBI_POSES)[number];

export type KubiPalette = { readonly [K in keyof typeof AVATAR_PALETTE]: string };

export interface KubiSvgOptions {
  /** Colours; defaults to the design-token palette (the same in light and dark theme). */
  palette?: KubiPalette;
  /** Extra space around the 120×120 drawing, in drawing units (app icon safe zones). */
  padding?: number;
  /** A full-bleed background colour (the legacy app icon); transparent when omitted. */
  background?: string;
}

/** Size of the drawing; the front face is the square (10, 30)–(90, 110). */
export const KUBI_VIEWBOX = 120;
/** The front face's box inside the drawing, for laying out the letter on top of it. */
export const KUBI_FRONT = { x: 10, y: 30, size: 80 } as const;

function face(pose: KubiPose, k: KubiPalette): string {
  const line = `fill="none" stroke="${k.tjara}" stroke-width="3.5" stroke-linecap="round"`;
  const openEye = (cx: number, id: string) =>
    `<g id="${id}"><ellipse cx="${cx}" cy="62" rx="7" ry="8" fill="${k.linne}" stroke="${k.tjara}" stroke-width="2.5"/>` +
    `<circle cx="${cx + 1}" cy="63" r="3.5" fill="${k.tjara}"/>` +
    `<circle cx="${cx + 2.5}" cy="60.5" r="1.2" fill="${k.linne}"/></g>`;
  const happyEye = (cx: number, id: string) =>
    `<path id="${id}" d="M${cx - 7},64 Q${cx},55 ${cx + 7},64" ${line}/>`;
  const cheeks =
    `<ellipse cx="27" cy="79" rx="6" ry="4" fill="${k.vete}"/>` +
    `<ellipse cx="73" cy="79" rx="6" ry="4" fill="${k.vete}"/>`;
  const tongue = (y: number) =>
    `<path d="M44,${y} Q50,${y - 5} 56,${y} Q54,${y + 5} 50,${y + 5} Q46,${y + 5} 44,${y} Z" fill="${k.dalarod}"/>`;
  switch (pose) {
    case 'idle':
      return (
        openEye(36, 'kubi-eye-left') +
        openEye(64, 'kubi-eye-right') +
        cheeks +
        `<path d="M40,81 Q50,91 60,81" ${line}/>`
      );
    case 'laugh':
      return (
        happyEye(36, 'kubi-eye-left') +
        happyEye(64, 'kubi-eye-right') +
        cheeks +
        `<path d="M36,77 L64,77 Q64,97 50,97 Q36,97 36,77 Z" fill="${k.tjara}" stroke="${k.tjara}" stroke-width="2" stroke-linejoin="round"/>` +
        tongue(91)
      );
    case 'wink':
      return (
        openEye(36, 'kubi-eye-left') +
        happyEye(64, 'kubi-eye-right') +
        cheeks +
        `<path d="M39,80 Q50,92 61,80" ${line}/>`
      );
    case 'letter':
      // A wheat ring like the LetterTile; the letter itself is drawn by the app.
      return `<path d="M27,38 L73,38 Q82,38 82,47 L82,93 Q82,102 73,102 L27,102 Q18,102 18,93 L18,47 Q18,38 27,38 Z" fill="none" stroke="${k.vete}" stroke-width="4"/>`;
  }
}

/** Kubi as a self-contained SVG (viewBox 0 0 120 120 plus `padding`). */
export function kubiSvg(pose: KubiPose, options: KubiSvgOptions = {}): string {
  const k = options.palette ?? AVATAR_PALETTE;
  const pad = options.padding ?? 0;
  const box = KUBI_VIEWBOX + pad * 2;
  const bg =
    options.background === undefined
      ? ''
      : `<rect x="${-pad}" y="${-pad}" width="${box}" height="${box}" fill="${options.background}"/>`;
  const edge = `stroke="${k.tjara}" stroke-width="3" stroke-linejoin="round"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${box} ${box}">` +
    bg +
    `<ellipse cx="56" cy="113" rx="42" ry="5" fill="${k.tjara}" fill-opacity="0.18"/>` +
    // Sprout on the top face.
    `<path d="M59,23 L59,11" fill="none" stroke="${k.tjara}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M59,12 C51,3 43,8 45,13 C49,17 55,16 59,12 Z" fill="${k.lov}" ${edge}/>` +
    `<path d="M59,12 C67,3 75,8 73,13 C69,17 63,16 59,12 Z" fill="${k.lov}" ${edge}/>` +
    // Top (Vete) and side (Allmogeblå) faces, then the Dalaröd front.
    `<path d="M17,33 L33,16 L106,16 L88,33 Z" fill="${k.vete}" ${edge}/>` +
    `<path d="M88,33 L106,16 L106,92 L88,107 Z" fill="${k.allmogebla}" ${edge}/>` +
    `<circle cx="98" cy="57" r="2.6" fill="${k.vete}"/>` +
    `<circle cx="98" cy="67" r="2.6" fill="${k.vete}"/>` +
    `<circle cx="94.5" cy="62" r="2.6" fill="${k.vete}"/>` +
    `<circle cx="101.5" cy="62" r="2.6" fill="${k.vete}"/>` +
    `<circle cx="98" cy="62" r="1.8" fill="${k.dalarod}"/>` +
    `<path d="M24,30 L76,30 Q90,30 90,44 L90,96 Q90,110 76,110 L24,110 Q10,110 10,96 L10,44 Q10,30 24,30 Z" fill="${k.dalarod}" ${edge}/>` +
    face(pose, k) +
    `</svg>`
  );
}
