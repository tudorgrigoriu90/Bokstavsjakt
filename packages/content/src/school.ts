import { perCountry, type ContentLang } from './countries';
import { deepFreeze, type DictionaryType, type ContentLabel } from './types';

export interface SchoolCategory {
  /** `<packId>.<slug>` */
  readonly id: string;
  readonly pack: string;
  readonly name: ContentLabel;
  /** Always set: school packs only use categories with a curated dictionary (BJ-286 AC3). */
  readonly dict: DictionaryType;
  readonly familySafe: true;
}

export interface SchoolPack {
  readonly id: string;
  readonly name: ContentLabel;
  readonly description: ContentLabel;
  readonly categories: readonly SchoolCategory[];
}

const CATALOGUES = perCountry((lang, content): readonly SchoolPack[] =>
  deepFreeze(
    content.schoolPacks.map((src) => ({
      id: src.id,
      name: { [lang]: src.name[0], en: src.name[1] },
      description: { [lang]: src.description[0], en: src.description[1] },
      categories: src.rows.map(([slug, local, en, dict]) => ({
        id: `${src.id}.${slug}`,
        pack: src.id,
        name: { [lang]: local, en },
        dict,
        familySafe: true as const,
      })),
    })),
  ),
);

/** School-safe packs (FR-151): geografi, NO, SO and engelska ord. */
export function getSchoolPacks(lang: ContentLang): readonly SchoolPack[] {
  return CATALOGUES[lang];
}

export function getSchoolPack(lang: ContentLang, id: string): SchoolPack | undefined {
  return getSchoolPacks(lang).find((p) => p.id === id);
}
