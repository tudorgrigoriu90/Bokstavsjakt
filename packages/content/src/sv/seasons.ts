import type { DictionaryType } from '../types';

/** [slug, local name (Swedish or Romanian), English name, dictionary type] */
export type SeasonRow = readonly [string, string, string, DictionaryType | null];

export interface SeasonSource {
  readonly id: string;
  readonly name: readonly [string, string];
  readonly description: readonly [string, string];
  /** Inclusive Europe/Stockholm calendar dates as [month, day] (OQ-24). */
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Seasonal skins add folk ornaments except for Melodifestivalen (BJ-206 AC4). */
  readonly folkOrnaments: boolean;
  readonly rows: readonly SeasonRow[];
}

/**
 * Seasonal event sets (FR-064): free for everyone inside the window, permanent for Pro (FR-121).
 * Category ids are `<setId>.<slug>`; never rename a slug once shipped. Ids start with `sasong_` so
 * they never collide with the paid packs (`melodifestivalen`, `jul_och_midsommar`).
 */
export const SV_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'sasong_mello',
    name: ['Mello-säsong', 'Song contest season'],
    description: [
      'Gratis under Mello-veckorna: kategorier om scen, publik och schlager.',
      'Free during the song contest weeks: categories about stage, crowd and pop songs.',
    ],
    from: [2, 1],
    to: [3, 31],
    folkOrnaments: false,
    rows: [
      ['publik', 'Något i publiken', 'Something in the audience', null],
      ['rekvisita', 'Rekvisita', 'Stage prop', null],
      ['tavlingsland', 'Land som röstar', 'Voting country', 'land'],
      ['finalstad', 'Stad med finalfest', 'City with a final party', 'stad'],
      ['snacks', 'Tv-snacks', 'TV snack', null],
      ['kostymdetalj', 'Kostymdetalj', 'Costume detail', null],
      ['musikinstrument', 'Instrument i en schlager', 'Instrument in a pop song', 'instrument'],
      ['kanslor', 'Känsla vid röstningen', 'Feeling during the vote', null],
    ],
  },
  {
    id: 'sasong_midsommar',
    name: ['Midsommar', 'Midsummer'],
    description: [
      'Gratis i juni: blommor, sill och dans kring stången.',
      'Free in June: flowers, herring and dancing round the maypole.',
    ],
    from: [6, 1],
    to: [6, 30],
    folkOrnaments: true,
    rows: [
      ['krans', 'Blomma i kransen', 'Flower in the wreath', 'blomma'],
      ['angsblomma', 'Ängsblomma', 'Meadow flower', 'blomma'],
      ['dans', 'Lek kring stången', 'Maypole game', null],
      ['sommarmat', 'Sommarmat', 'Summer food', 'matratt'],
      ['sommarbar', 'Sommarbär', 'Summer berry', 'bar'],
      ['sommarort', 'Sommarort', 'Summer resort', 'svensk-ort'],
      ['badplats', 'Badsjö eller hav', 'Lake or sea to swim in', 'vatten'],
      ['utelek', 'Utelek', 'Outdoor game', null],
      ['sommardryck', 'Sommardryck', 'Summer drink', 'dryck'],
    ],
  },
  {
    id: 'sasong_jul',
    name: ['Jul', 'Christmas'],
    description: [
      'Gratis i december: julbord, klappar och snö.',
      'Free in December: Christmas buffet, presents and snow.',
    ],
    from: [12, 1],
    to: [12, 31],
    folkOrnaments: true,
    rows: [
      ['adventsljus', 'Något som lyser i advent', 'Something lit in Advent', null],
      ['julbak', 'Julbak', 'Christmas baking', 'bakverk'],
      ['onskelista', 'På önskelistan', 'On the wish list', null],
      ['granen', 'Något i granen', 'Something on the tree', null],
      ['vinterdjur', 'Vinterdjur', 'Winter animal', 'djur'],
      ['vinterklader', 'Vinterkläder', 'Winter clothing', 'klader'],
      ['julkrydda', 'Julkrydda', 'Christmas spice', 'krydda'],
      ['snolek', 'Lek i snön', 'Game in the snow', null],
      ['julnamn', 'Namn i almanackan i december', 'Name day in December', 'fornamn'],
    ],
  },
];
