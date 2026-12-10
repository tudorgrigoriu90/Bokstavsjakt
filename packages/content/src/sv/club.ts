import type { PackSource } from './packs';

export interface ClubDropSource extends PackSource {
  /** `YYYY-MM`: the drop goes live on the 1st of this month, Swedish time. */
  readonly month: string;
}

/**
 * Monthly Kubi Club drops (BJ-341, ADR 0009). Ids are `club_YYYY_MM`, category ids
 * `<dropId>.<slug>`; never rename a slug once shipped. One drop per month, in month order.
 */
export const SV_CLUB_DROP_SOURCES: readonly ClubDropSource[] = [
  {
    id: 'club_2026_12',
    month: '2026-12',
    name: ['Vintermys', 'Winter cosy'],
    description: [
      'Filtar, varm choklad och snö utanför fönstret – kategorier för mörka kvällar.',
      'Blankets, hot chocolate and snow outside – categories for dark evenings.',
    ],
    rows: [
      ['varm-dryck', 'Varm dryck', 'Hot drink', 'dryck'],
      ['mysplagg', 'Mysplagg', 'Cosy garment', 'klader'],
      ['gryta', 'Vintergryta', 'Winter stew', 'matratt'],
      ['ugnsbakat', 'Något nybakat', 'Something freshly baked', 'bakverk'],
      ['ide', 'Djur som går i ide', 'Hibernating animal', 'djur'],
      ['vinterfagel', 'Fågel vid fågelbordet', 'Bird at the feeder', 'fagel'],
      ['barrtrad', 'Barrträd', 'Conifer', 'trad'],
      ['skidort', 'Skidort', 'Ski resort', 'svensk-ort'],
      ['vinterresa', 'Land att fly vintern till', 'Country to escape winter to', 'land'],
      ['stugan', 'Sak i stugan', 'Thing in the cabin', null],
      ['varmer', 'Något som värmer', 'Something warming', null],
      ['soffbok', 'Bok att läsa i soffan', 'Book for the sofa', null],
    ],
  },
  {
    id: 'club_2027_01',
    month: '2027-01',
    name: ['Nystart', 'Fresh start'],
    description: [
      'Nyårslöften, drömresor och nya hobbyer – kategorier för ett helt nytt år.',
      'Resolutions, dream trips and new hobbies – categories for a brand new year.',
    ],
    rows: [
      ['traningsform', 'Träningsform', 'Way to work out', 'sport'],
      ['mellanmal', 'Nyttigt mellanmål', 'Healthy snack', 'frukt'],
      ['matlada', 'Grönt i matlådan', 'Greens in the lunch box', 'gronsak'],
      ['sprak', 'Språk att lära sig', 'Language to learn', 'sprak'],
      ['dromresa', 'Drömresa', 'Dream trip', 'land'],
      ['storstad', 'Storstad att besöka', 'City to visit', 'stad'],
      ['dromyrke', 'Drömyrke', 'Dream job', 'yrke'],
      ['instrument', 'Instrument att lära sig', 'Instrument to learn', 'instrument'],
      ['krukvaxt', 'Krukväxt', 'Houseplant', 'vaxt'],
      ['nyarslofte', 'Nyårslöfte', 'New Year’s resolution', null],
      ['ny-hobby', 'Ny hobby', 'New hobby', null],
      ['rensa', 'Sak att rensa ut', 'Thing to clear out', null],
    ],
  },
];
