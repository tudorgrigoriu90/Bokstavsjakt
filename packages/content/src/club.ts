import type { PackCategory } from './packs';
import { localDate } from './seasons';
import { SV_CLUB_DROP_SOURCES } from './sv/club';
import { deepFreeze, type ContentLabel, type ContentLang } from './types';

/**
 * A monthly Kubi Club drop (BJ-341, ADR 0009): a themed category pack that goes live on the 1st of
 * its month for Club members (and "Alla paket" owners). Others see it as a preview. It has no
 * store product of its own.
 */
export interface ClubDrop {
  /** `club_YYYY_MM`; matches `public.packs.id` and `public.club_drops.pack_id`. */
  readonly id: string;
  readonly month: string;
  readonly lang: ContentLang;
  readonly name: ContentLabel;
  readonly description: ContentLabel;
  readonly categories: readonly PackCategory[];
}

const CATALOGUES: Record<ContentLang, readonly ClubDrop[]> = {
  sv: deepFreeze(
    SV_CLUB_DROP_SOURCES.map((src) => ({
      id: src.id,
      month: src.month,
      lang: 'sv' as const,
      name: { sv: src.name[0], en: src.name[1] },
      description: { sv: src.description[0], en: src.description[1] },
      categories: src.rows.map(([slug, sv, en, dict, familySafe = true]) => ({
        id: `${src.id}.${slug}`,
        pack: src.id,
        name: { sv, en },
        dict,
        familySafe,
      })),
    })),
  ),
  // Romanian drops are not written yet (OQ-78).
  ro: [],
};

export function getClubDrops(lang: ContentLang): readonly ClubDrop[] {
  return CATALOGUES[lang];
}

export function getClubDrop(lang: ContentLang, id: string): ClubDrop | undefined {
  return CATALOGUES[lang].find((d) => d.id === id);
}

/**
 * True from midnight on the 1st of the drop's month in its country (Swedish time for sv). The
 * client mirror of `bj.club_drop_live`; the server stays authoritative.
 */
export function isClubDropLive(drop: ClubDrop, now: Date): boolean {
  const { year, month } = localDate(now, drop.lang);
  return `${year}-${String(month).padStart(2, '0')}` >= drop.month;
}

/** The drops that are live at `now`, oldest first. */
export function liveClubDrops(lang: ContentLang, now: Date): readonly ClubDrop[] {
  return CATALOGUES[lang].filter((d) => isClubDropLive(d, now));
}
