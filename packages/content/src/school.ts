import { SV_SCHOOL_PACK_SOURCES } from './sv/school';
import { deepFreeze, type ContentLang, type DictionaryType, type Label } from './types';

export interface SchoolCategory {
  /** `<packId>.<slug>` */
  readonly id: string;
  readonly pack: string;
  readonly name: Label;
  /** Always set: school packs only use categories with a curated dictionary (BJ-286 AC3). */
  readonly dict: DictionaryType;
  readonly familySafe: true;
}

export interface SchoolPack {
  readonly id: string;
  readonly name: Label;
  readonly description: Label;
  readonly categories: readonly SchoolCategory[];
}

const CATALOGUES: Record<ContentLang, readonly SchoolPack[]> = {
  sv: deepFreeze(
    SV_SCHOOL_PACK_SOURCES.map((src) => ({
      id: src.id,
      name: { sv: src.name[0], en: src.name[1] },
      description: { sv: src.description[0], en: src.description[1] },
      categories: src.rows.map(([slug, sv, en, dict]) => ({
        id: `${src.id}.${slug}`,
        pack: src.id,
        name: { sv, en },
        dict,
        familySafe: true as const,
      })),
    })),
  ),
};

/** School-safe packs (FR-151): geografi, NO, SO and engelska ord. */
export function getSchoolPacks(lang: ContentLang): readonly SchoolPack[] {
  return CATALOGUES[lang];
}

export function getSchoolPack(lang: ContentLang, id: string): SchoolPack | undefined {
  return CATALOGUES[lang].find((p) => p.id === id);
}
