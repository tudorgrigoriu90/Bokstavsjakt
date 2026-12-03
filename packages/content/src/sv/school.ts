import type { DictionaryType } from '../types';

/** [slug, Swedish name, English name, dictionary type] — every school category has a dictionary. */
export type SchoolRow = readonly [string, string, string, DictionaryType];

export interface SchoolPackSource {
  readonly id: string;
  readonly name: readonly [string, string];
  readonly description: readonly [string, string];
  readonly rows: readonly SchoolRow[];
}

/**
 * School-safe packs (FR-151, BJ-286): family-safe categories backed by curated dictionaries, so
 * every round gets "✓ Känt ord". Category ids are `<packId>.<slug>`; never rename a slug once
 * shipped. Which entitlement unlocks them (school licence, BJ-287) is decided server-side.
 */
export const SV_SCHOOL_PACK_SOURCES: readonly SchoolPackSource[] = [
  {
    id: 'skola_geografi',
    name: ['Geografi', 'Geography'],
    description: [
      'Länder, huvudstäder, vatten och Sveriges landskap, län och kommuner.',
      "Countries, capitals, waters and Sweden's provinces, counties and municipalities.",
    ],
    rows: [
      ['land', 'Land på kartan', 'Country on the map', 'land'],
      ['huvudstad', 'Huvudstad i världen', 'World capital', 'huvudstad'],
      ['stad', 'Stad i världen', 'City of the world', 'stad'],
      ['vatten', 'Sjö, hav eller älv', 'Lake, sea or river', 'vatten'],
      ['landskap', 'Landskap i Sverige', 'Province of Sweden', 'landskap'],
      ['lan', 'Län i Sverige', 'County of Sweden', 'lan'],
      ['kommun', 'Kommun i Sverige', 'Municipality of Sweden', 'kommun'],
      ['ort', 'Ortnamn i Sverige', 'Swedish place name', 'svensk-ort'],
    ],
  },
  {
    id: 'skola_no',
    name: ['NO – natur och teknik', 'Science and technology'],
    description: [
      'Djur, växter, svampar, kroppen och periodiska systemet.',
      'Animals, plants, fungi, the human body and the periodic table.',
    ],
    rows: [
      ['djur', 'Djur i naturen', 'Animal in the wild', 'djur'],
      ['fagel', 'Fågel i Norden', 'Nordic bird', 'fagel'],
      ['fisk', 'Fisk i sjö eller hav', 'Fish in a lake or sea', 'fisk'],
      ['insekt', 'Insekt eller kryp', 'Insect or creepy-crawly', 'insekt'],
      ['trad', 'Träd i skogen', 'Tree in the forest', 'trad'],
      ['blomma', 'Vild blomma', 'Wild flower', 'blomma'],
      ['svamp', 'Svamp i naturen', 'Fungus in nature', 'svamp'],
      ['vaxt', 'Växt i naturen', 'Plant in nature', 'vaxt'],
      ['kroppsdel', 'Del av människokroppen', 'Part of the human body', 'kroppsdel'],
      ['grundamne', 'Ämne i periodiska systemet', 'Element in the periodic table', 'grundamne'],
    ],
  },
  {
    id: 'skola_so',
    name: ['SO – samhälle och historia', 'Social studies and history'],
    description: [
      'Språk, yrken, religioner, valutor, världsdelar och Sveriges kungar.',
      "Languages, jobs, religions, currencies, continents and Sweden's monarchs.",
    ],
    rows: [
      ['sprak', 'Språk som talas i världen', 'Language spoken in the world', 'sprak'],
      ['yrke', 'Yrke i samhället', 'Job in society', 'yrke'],
      ['religion', 'Religion eller livsåskådning', 'Religion or worldview', 'religion'],
      ['valuta', 'Valuta', 'Currency', 'valuta'],
      ['varldsdel', 'Världsdel eller världshav', 'Continent or world ocean', 'varldsdel-hav'],
      ['monark', 'Svensk kung eller drottning', 'Swedish monarch', 'svensk-monark'],
    ],
  },
  {
    id: 'skola_engelska',
    name: ['Engelska ord', 'English words'],
    description: [
      'Svara på engelska: djur, färger, mat, kroppen, yrken och kläder.',
      'Answer in English: animals, colours, food, the body, jobs and clothes.',
    ],
    rows: [
      ['djur', 'Djur på engelska', 'Animal in English', 'engelskt-djur'],
      ['farg', 'Färg på engelska', 'Colour in English', 'engelsk-farg'],
      ['mat', 'Mat på engelska', 'Food in English', 'engelsk-mat'],
      ['kroppsdel', 'Kroppsdel på engelska', 'Body part in English', 'engelsk-kroppsdel'],
      ['yrke', 'Yrke på engelska', 'Job in English', 'engelskt-yrke'],
      ['klader', 'Klädesplagg på engelska', 'Clothing in English', 'engelskt-kladesplagg'],
    ],
  },
];
