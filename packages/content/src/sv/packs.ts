import type { DictionaryType } from '../types';

/** [slug, Swedish name, English name, dictionary type, family-safe (default true)] */
export type PackRow = readonly [string, string, string, DictionaryType | null, boolean?];

export interface PackSource {
  readonly id: string;
  readonly name: readonly [string, string];
  readonly description: readonly [string, string];
  readonly rows: readonly PackRow[];
}

/**
 * Paid category packs (FR-063, PRD §8.3, BJ-205). Category ids are `<packId>.<slug>` (docs/API.md
 * §6); never rename a slug once shipped.
 */
export const SV_PACK_SOURCES: readonly PackSource[] = [
  {
    id: 'melodifestivalen',
    name: ['Melodifestivalen', 'Melodifestivalen'],
    description: [
      'Glitter, schlager och vindmaskiner – kategorier för hela Mello-säsongen.',
      'Glitter, schlager and wind machines – categories for the whole song contest season.',
    ],
    rows: [
      ['artist', 'Melloartist', 'Song contest artist', 'svensk-artist'],
      ['lat', 'Mellolåt', 'Song contest entry', null],
      ['eurovisionland', 'Eurovisionland', 'Eurovision country', 'land'],
      ['deltavlingsstad', 'Deltävlingsstad', 'Heat host city', 'svensk-ort'],
      ['glittrar', 'Något som glittrar', 'Something sparkly', null],
      ['scenklader', 'Scenkläder', 'Stage outfit', 'klader'],
      ['instrument', 'Instrument på scen', 'Instrument on stage', 'instrument'],
      ['danssteg', 'Danssteg', 'Dance move', null],
      ['programledare', 'Programledare', 'TV presenter', null],
      ['schlagerord', 'Ord i en schlager', 'Word in a schlager', null],
      ['scenfarg', 'Färg på scenen', 'Stage colour', 'farg'],
    ],
  },
  {
    id: 'sport_i_sverige',
    name: ['Sport i Sverige', 'Sport in Sweden'],
    description: [
      'Från Vasaloppet till derbyt – svensk idrott i alla former.',
      'From Vasaloppet to the derby – Swedish sport in every form.',
    ],
    rows: [
      ['idrottsstjarna', 'Svensk idrottsstjärna', 'Swedish sports star', null],
      ['sommarsport', 'Sommarsport', 'Summer sport', 'sport'],
      ['vintergren', 'Vintergren', 'Winter discipline', 'sport'],
      ['fotbollsklubb', 'Svensk fotbollsklubb', 'Swedish football club', 'svenskt-lag'],
      ['hockeyklubb', 'Svensk hockeyklubb', 'Swedish ice hockey club', 'svenskt-lag'],
      ['idrottsort', 'Idrottsort', 'Sports town', 'svensk-ort'],
      ['arena', 'Svensk arena', 'Swedish arena', null],
      ['klassiskt-lopp', 'Klassiskt lopp', 'Classic race', null],
      ['traningsvaskan', 'Sak i träningsväskan', 'Something in a gym bag', null],
      ['laktaren', 'Något man ropar på läktaren', 'Chant from the stands', null],
    ],
  },
  {
    id: 'mat_och_fika',
    name: ['Svensk mat & fika', 'Swedish food & fika'],
    description: [
      'Husmanskost, smörgåsbord och sju sorters kakor.',
      'Home cooking, smörgåsbord and seven kinds of cookies.',
    ],
    rows: [
      ['sju-sorter', 'En av sju sorters kakor', 'One of the seven cookies', 'bakverk'],
      ['husmanskost', 'Husmanskost', 'Traditional Swedish dish', 'matratt'],
      ['smorgasbord', 'På smörgåsbordet', 'On the smörgåsbord', 'matratt'],
      ['krydda', 'Krydda i skafferiet', 'Spice in the pantry', 'krydda'],
      ['fikadryck', 'Något att dricka till fikat', 'Drink for fika', 'dryck'],
      ['skogssvamp', 'Svamp i skogen', 'Forest mushroom', 'svamp'],
      ['plockbar', 'Bär att plocka', 'Berry to pick', 'bar'],
      ['rotfrukt', 'Rotfrukt eller grönsak', 'Root vegetable', 'gronsak'],
      ['fruktskal', 'Frukt i fruktskålen', 'Fruit in the bowl', 'frukt'],
      ['losgodis', 'Lösgodis', 'Pick-and-mix sweet', null],
      ['ost', 'Svensk ost', 'Swedish cheese', null],
    ],
  },
  {
    id: 'landskap_och_kommuner',
    name: ['Landskap & kommuner', 'Provinces & municipalities'],
    description: [
      'Hela Sverige från Ystad till Haparanda – kommuner, sjöar och landskapsdjur.',
      'All of Sweden from Ystad to Haparanda – municipalities, lakes and provincial animals.',
    ],
    rows: [
      ['norrland', 'Kommun i Norrland', 'Municipality in Norrland', 'kommun'],
      ['svealand', 'Kommun i Svealand', 'Municipality in Svealand', 'kommun'],
      ['gotaland', 'Kommun i Götaland', 'Municipality in Götaland', 'kommun'],
      ['tatort', 'Tätort', 'Swedish locality', 'svensk-ort'],
      ['residensstad', 'Residensstad', 'County seat', 'svensk-ort'],
      ['landskapsdjur', 'Landskapsdjur', 'Provincial animal', 'djur'],
      ['landskapsblomma', 'Landskapsblomma', 'Provincial flower', 'blomma'],
      ['sjo', 'Sjö i Sverige', 'Lake in Sweden', 'vatten'],
      ['alv', 'Älv i Sverige', 'River in Sweden', 'vatten'],
      ['skargardso', 'Skärgårdsö', 'Archipelago island', null],
      ['fjall', 'Fjäll', 'Swedish mountain', null],
    ],
  },
  {
    id: 'film_och_tv',
    name: ['Film & TV', 'Film & TV'],
    description: [
      'Filmklassiker, julkalendrar och serier att sträckkolla.',
      'Film classics, TV advent calendars and series to binge.',
    ],
    rows: [
      ['filmklassiker', 'Svensk filmklassiker', 'Swedish film classic', null],
      ['tv-program', 'Svenskt TV-program', 'Swedish TV show', null],
      ['julkalender', 'Julkalender på TV', 'TV advent calendar', null],
      ['skadespelare', 'Svensk skådespelare', 'Swedish actor', null],
      ['regissor', 'Regissör', 'Film director', null],
      ['filmfigur', 'Filmfigur', 'Film character', null],
      ['streamingserie', 'Streamingserie', 'Streaming series', null],
      ['deckare', 'Deckare eller thriller', 'Crime drama', null],
      ['barnfilm', 'Barnfilm', "Children's film", null],
      ['filmgenre', 'Filmgenre', 'Film genre', null],
      ['skrackfilm', 'Skräckfilm', 'Scary film', null, false],
    ],
  },
  {
    id: 'jul_och_midsommar',
    name: ['Jul & midsommar', 'Christmas & midsummer'],
    description: [
      'Julbord, julklappar, sill och små grodorna – högtiderna i en kategorilåda.',
      'Christmas table, presents, herring and frog dances – the holidays in one pack.',
    ],
    rows: [
      ['julbord', 'På julbordet', 'On the Christmas table', 'matratt'],
      ['julklapp', 'Julklapp', 'Christmas present', null],
      ['julsang', 'Julsång', 'Christmas song', null],
      ['julpynt', 'Julpynt', 'Christmas decoration', null],
      ['julgodis', 'Julgodis', 'Christmas sweets', null],
      ['midsommarbord', 'På midsommarbordet', 'On the midsummer table', 'matratt'],
      ['midsommarblomma', 'Midsommarblomma', 'Midsummer flower', 'blomma'],
      ['midsommarlek', 'Lek på midsommar', 'Midsummer game', null],
      ['sommarsang', 'Sommarsång', 'Summer song', null],
      ['semesterort', 'Semesterort i Sverige', 'Swedish holiday spot', 'svensk-ort'],
      ['sommarbar', 'Sommarens bär och frukt', 'Summer berry or fruit', 'vaxt'],
    ],
  },
];
