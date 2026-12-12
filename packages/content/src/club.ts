import { localDate } from '@bokstavsjakt/game-core';
import { perCountry, type ContentLang } from './countries';
import { packCategories, type PackCategory } from './packs';
import { deepFreeze, type ContentLabel } from './types';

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

/** A country without drops yet (Romania, OQ-78) has an empty catalogue. */
const CATALOGUES = perCountry((lang, content): readonly ClubDrop[] =>
  deepFreeze(
    content.clubDrops.map((src) => ({
      id: src.id,
      month: src.month,
      lang,
      name: { [lang]: src.name[0], en: src.name[1] },
      description: { [lang]: src.description[0], en: src.description[1] },
      categories: packCategories(lang, src),
    })),
  ),
);

export function getClubDrops(lang: ContentLang): readonly ClubDrop[] {
  return CATALOGUES[lang];
}

export function getClubDrop(lang: ContentLang, id: string): ClubDrop | undefined {
  return getClubDrops(lang).find((d) => d.id === id);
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
  return getClubDrops(lang).filter((d) => isClubDropLive(d, now));
}
