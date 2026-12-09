import { SV_PACK_SOURCES } from './sv/packs';
import { deepFreeze, type ContentLang, type DictionaryType, type ContentLabel } from './types';

/** Store product ids (RevenueCat / Play Billing, PRD §8.3). Pro alone never unlocks packs (§8.2). */
export const PRO_PRODUCT_ID = 'pro';
/** "Alla paket": every pack, including packs added later. */
export const ALL_PACKS_PRODUCT_ID = 'all_packs';

export interface PackCategory {
  /** `<packId>.<slug>` (docs/API.md §6). */
  readonly id: string;
  readonly pack: string;
  readonly name: ContentLabel;
  readonly dict: DictionaryType | null;
  readonly familySafe: boolean;
}

export interface CategoryPack {
  /** Matches `public.packs.id` (`^[a-z0-9_]+$`). */
  readonly id: string;
  /** Store product id: `pack_<id>`; entitlement `pack_<id>` or `all_packs` unlocks it. */
  readonly productId: string;
  readonly name: ContentLabel;
  readonly description: ContentLabel;
  readonly categories: readonly PackCategory[];
}

export function packProductId(packId: string): string {
  return `pack_${packId}`;
}

const CATALOGUES: Record<ContentLang, readonly CategoryPack[]> = {
  sv: deepFreeze(
    SV_PACK_SOURCES.map((src) => ({
      id: src.id,
      productId: packProductId(src.id),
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
  // No Romanian packs at launch; Pro works in every country (OQ-70).
  ro: [],
};

export function getPacks(lang: ContentLang): readonly CategoryPack[] {
  return CATALOGUES[lang];
}

export function getPack(lang: ContentLang, id: string): CategoryPack | undefined {
  return CATALOGUES[lang].find((p) => p.id === id);
}

/** The pack a category id belongs to, or undefined for library/custom categories. */
export function packOfCategory(lang: ContentLang, categoryId: string): CategoryPack | undefined {
  const dot = categoryId.indexOf('.');
  const pack = dot > 0 ? getPack(lang, categoryId.slice(0, dot)) : undefined;
  return pack?.categories.some((c) => c.id === categoryId) ? pack : undefined;
}

/**
 * Client mirror of the server rule `has_pack(uid, packId)` (BJ-205 AC2) over the
 * `get_entitlements` result: owned through the pack itself or through "Alla paket". Pro does not
 * count. The server stays authoritative.
 */
export function ownsPack(
  packId: string,
  entitlements: { readonly packs: readonly string[]; readonly allPacks: boolean },
): boolean {
  return entitlements.allPacks || entitlements.packs.includes(packId);
}
