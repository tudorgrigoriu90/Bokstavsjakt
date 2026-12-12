import type { ThemeId } from '../categories';
import type { DictionaryType } from '../types';

/** [slug, Hungarian name, English name, family-safe (default true)] */
export type HuRow = readonly [string, string, string, boolean?];

/**
 * Hungarian dictionaries behind "known word" per library id (BJ-439, BJ-440). Categories without
 * an entry have no dictionary: players vote (OQ-244).
 */
export const HU_DICTS: Readonly<Record<string, DictionaryType>> = {
  'klassiker.orszag': 'land',
  'klassiker.varos': 'stad',
  'klassiker.fiu': 'pojknamn',
  'klassiker.lany': 'flicknamn',
  'klassiker.allat': 'djur',
  'klassiker.noveny': 'vaxt',
  'klassiker.foglalkozas': 'yrke',
  'klassiker.keresztnev': 'fornamn',
  'klassiker.folyo-to': 'vatten',
  'klassiker.szin': 'farg',
  'klassiker.fovaros': 'huvudstad',
  'sverige.magyar-telepules': 'ungersk-ort',
  'sverige.varmegye': 'varmegye',
  'mat.gyumolcs': 'frukt',
  'mat.zoldseg': 'gronsak',
  'mat.ital': 'dryck',
  'mat.fuszer': 'krydda',
  'kultur.hangszer': 'instrument',
  'sport.sportag': 'sport',
  'vardag.ruha': 'klader',
  'vardag.jarmu': 'fordon',
  'vardag.testresz': 'kroppsdel',
  'natur.madar': 'fagel',
  'natur.hal': 'fisk',
  'natur.rovar': 'insekt',
  'natur.fa': 'trad',
  'natur.virag': 'blomma',
  'natur.gomba': 'svamp',
};

/**
 * The Hungarian category library (BJ-440): the themes and slots of the Romanian library
 * (`ro/categories.ts`), labels proposed by the research dossier (§3.3) and to be reviewed by a
 * native speaker (OQ-248). `sverige` holds the home-country theme, named "Magyarország". Ids are
 * `<theme>.<slug>` and stable.
 */
export const HU_ROWS: Readonly<Record<Exclude<ThemeId, 'skola'>, readonly HuRow[]>> = {
  klassiker: [
    ['orszag', 'Ország', 'Country'],
    ['varos', 'Város', 'City'],
    ['fiu', 'Fiú', 'Boy’s name'],
    ['lany', 'Lány', 'Girl’s name'],
    ['allat', 'Állat', 'Animal'],
    ['noveny', 'Növény', 'Plant'],
    ['targy', 'Tárgy', 'Thing'],
    ['foglalkozas', 'Foglalkozás', 'Job'],
    ['keresztnev', 'Keresztnév', 'First name'],
    ['folyo-to', 'Folyó vagy tó', 'River or lake'],
    ['szin', 'Szín', 'Colour'],
    ['hires-ember', 'Híres ember', 'Famous person'],
    ['vezeteknev', 'Vezetéknév', 'Surname'],
    ['fovaros', 'Főváros', 'Capital city'],
  ],
  sverige: [
    ['magyar-telepules', 'Magyar város vagy falu', 'Hungarian town or village'],
    ['varmegye', 'Vármegye', 'Hungarian county'],
    ['magyar-folyo', 'Magyar folyó vagy tó', 'Hungarian river or lake'],
    ['hegy', 'Hegy vagy hegység', 'Mountain or range'],
    ['magyar-etel', 'Magyar étel', 'Hungarian dish'],
    ['hires-magyar', 'Híres magyar', 'Famous Hungarian'],
    ['tajegyseg', 'Tájegység', 'Region'],
    ['hagyomany', 'Hagyomány vagy szokás', 'Custom or tradition'],
    ['budapest', 'Budapesti kerület, városrész', 'Budapest district or quarter'],
  ],
  mat: [
    ['gyumolcs', 'Gyümölcs', 'Fruit'],
    ['zoldseg', 'Zöldség', 'Vegetable'],
    ['ital', 'Ital', 'Drink'],
    ['edesseg', 'Édesség', 'Dessert'],
    ['fuszer', 'Fűszer', 'Spice'],
    ['sajt', 'Sajt', 'Cheese'],
    ['foetel', 'Főétel', 'Main course'],
    ['sutemeny-hozzavalo', 'Süteményhozzávaló', 'Baking ingredient'],
  ],
  kultur: [
    ['film', 'Film', 'Film'],
    ['konyv', 'Könyvcím', 'Book title'],
    ['dal', 'Dal', 'Song'],
    ['hangszer', 'Hangszer', 'Musical instrument'],
    ['mesehos', 'Mesehős', 'Fairy-tale character'],
    ['iro', 'Író', 'Writer'],
    ['tanc', 'Tánc', 'Dance'],
    ['sorozat', 'Tévésorozat', 'TV series'],
  ],
  sport: [
    ['sportag', 'Sportág', 'Sport'],
    ['sportolo', 'Sportoló', 'Famous athlete'],
    ['focicsapat', 'Focicsapat', 'Football team'],
    ['sportszer', 'Sportszer', 'Sports gear'],
    ['tarsasjatek', 'Társasjáték', 'Board game'],
    ['olimpiai', 'Olimpiai szám', 'Olympic event'],
    ['teli-sport', 'Téli sport', 'Winter sport'],
    ['stadion', 'Stadion vagy aréna', 'Stadium or arena'],
  ],
  vardag: [
    ['ruha', 'Ruhanemű', 'Clothing'],
    ['butor', 'Bútor', 'Furniture'],
    ['konyha', 'Konyhai tárgy', 'Kitchen item'],
    ['jarmu', 'Jármű', 'Vehicle'],
    ['bolt', 'Bolt', 'Shop'],
    ['testresz', 'Testrész', 'Body part'],
    ['jatek', 'Játék', 'Toy'],
    ['iskola', 'Iskolai dolog', 'Thing at school'],
  ],
  natur: [
    ['madar', 'Madár', 'Bird'],
    ['hal', 'Hal', 'Fish'],
    ['rovar', 'Rovar', 'Insect'],
    ['fa', 'Fa', 'Tree'],
    ['virag', 'Virág', 'Flower'],
    ['gomba', 'Gomba', 'Mushroom'],
    ['idojaras', 'Időjárás', 'Weather'],
    ['asvany', 'Kő vagy ásvány', 'Rock or mineral'],
  ],
  kluriga: [
    ['valami-piros', 'Valami piros', 'Something red'],
    ['valami-kerek', 'Valami kerek', 'Something round'],
    ['valami-hideg', 'Valami hideg', 'Something cold'],
    ['valami-hangos', 'Valami hangos', 'Something loud'],
    ['hatizsak', 'Ami a hátizsákban van', 'Something in a backpack'],
    ['kifogas', 'Kifogás késésre', 'Excuse for being late'],
    ['szuperkepesseg', 'Szuperképesség', 'Superpower'],
    ['hosszu-szo', 'Hosszú szó', 'Long word'],
    ['bor', 'Bor vagy röviditál', 'Wine or spirits', false],
  ],
};

/** Hungarian theme names, in the order of the Swedish MVP themes. */
export const HU_THEME_NAMES: Readonly<Record<Exclude<ThemeId, 'skola'>, string>> = {
  klassiker: 'Klasszikusok',
  sverige: 'Magyarország',
  mat: 'Étel és ital',
  kultur: 'Kultúra',
  sport: 'Sport',
  vardag: 'Hétköznapok',
  natur: 'Természet',
  kluriga: 'Vicces és nehéz',
};
