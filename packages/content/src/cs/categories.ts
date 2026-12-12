import type { ThemeId } from '../categories';
import type { LibraryRow } from '../country';
import type { DictionaryType } from '../types';

/**
 * Czech dictionaries behind "✓ Známé slovo" per library id (BJ-431, BJ-432). Only categories
 * with a clean list have one; the others are decided by the players' vote.
 */
export const CS_DICTS: Readonly<Record<string, DictionaryType>> = {
  'klassiker.jmeno': 'fornamn',
  'klassiker.zvire': 'djur',
  'klassiker.mesto': 'stad',
  'klassiker.zeme': 'land',
  'klassiker.rostlina': 'vaxt',
  'klassiker.povolani': 'yrke',
  'klassiker.reka': 'vatten',
  'klassiker.barva': 'farg',
  'sverige.ceske-mesto': 'cesky-ort',
  'sverige.kraj': 'kraj',
  'sverige.hory': 'ceske-hory',
  'mat.ovoce': 'frukt',
  'sport.sport': 'sport',
  'natur.ptak': 'fagel',
  'natur.ryba': 'fisk',
  'natur.hmyz': 'insekt',
  'natur.houba': 'svamp',
};

/**
 * The Czech category library (BJ-432). Theme ids are shared with the Swedish library (`sverige`
 * holds the home-country theme, named "Česko"). Ids are `<theme>.<slug>`, ASCII and stable. The
 * names follow the categories Czech players use most (research dossier, jmenomesto.net ranking
 * and Czech Wikipedia); every name awaits a native speaker's review (OQ-227).
 */
export const CS_ROWS: Readonly<Partial<Record<ThemeId, readonly LibraryRow[]>>> = {
  klassiker: [
    ['jmeno', 'Jméno', 'First name'],
    ['zvire', 'Zvíře', 'Animal'],
    ['mesto', 'Město', 'City'],
    ['vec', 'Věc', 'Thing'],
    ['zeme', 'Země', 'Country'],
    ['rostlina', 'Rostlina', 'Plant'],
    ['povolani', 'Povolání', 'Job'],
    ['reka', 'Řeka', 'River'],
    ['jidlo', 'Jídlo', 'Food'],
    ['prijmeni', 'Příjmení', 'Surname'],
    ['barva', 'Barva', 'Colour'],
  ],
  sverige: [
    ['ceske-mesto', 'České město', 'Czech town'],
    ['kraj', 'Kraj', 'Czech region'],
    ['ceska-reka', 'Česká řeka', 'Czech river'],
    ['hory', 'Hory nebo pohoří', 'Mountain or range'],
    ['hrad-zamek', 'Hrad nebo zámek', 'Castle or chateau'],
    ['ceske-jidlo', 'České jídlo', 'Czech dish'],
    ['ceska-osobnost', 'Česká osobnost', 'Famous Czech'],
    ['tradice', 'Tradice nebo zvyk', 'Custom or tradition'],
  ],
  mat: [
    ['ovoce', 'Ovoce', 'Fruit'],
    ['zelenina', 'Zelenina', 'Vegetable'],
    ['piti', 'Pití', 'Drink'],
    ['sladkost', 'Sladkost', 'Sweet'],
    ['koreni', 'Koření', 'Spice'],
    ['syr', 'Sýr', 'Cheese'],
    ['polevka', 'Polévka', 'Soup'],
    ['lednice', 'Co najdeš v lednici', 'Something in the fridge'],
  ],
  kultur: [
    ['film', 'Film', 'Film'],
    ['kniha', 'Kniha', 'Book title'],
    ['pisen', 'Píseň', 'Song'],
    ['hudebni-nastroj', 'Hudební nástroj', 'Musical instrument'],
    ['pohadkova-postava', 'Pohádková postava', 'Fairy-tale character'],
    ['spisovatel', 'Spisovatel', 'Writer'],
    ['tanec', 'Tanec', 'Dance'],
    ['serial', 'Seriál', 'TV series'],
  ],
  sport: [
    ['sport', 'Sport', 'Sport'],
    ['sportovec', 'Sportovec', 'Famous athlete'],
    ['fotbalovy-tym', 'Fotbalový tým', 'Football team'],
    ['sportovni-vybaveni', 'Sportovní vybavení', 'Sports gear'],
    ['hra', 'Společenská hra', 'Board game'],
    ['olympijsky-sport', 'Olympijský sport', 'Olympic event'],
    ['zimni-sport', 'Zimní sport', 'Winter sport'],
    ['stadion', 'Stadion nebo hala', 'Stadium or arena'],
  ],
  vardag: [
    ['obleceni', 'Oblečení', 'Clothing'],
    ['nabytek', 'Nábytek', 'Furniture'],
    ['kuchyne', 'Věc v kuchyni', 'Kitchen item'],
    ['dopravni-prostredek', 'Dopravní prostředek', 'Vehicle'],
    ['obchod', 'Obchod', 'Shop'],
    ['cast-tela', 'Část těla', 'Body part'],
    ['hracka', 'Hračka', 'Toy'],
    ['skola', 'Věc do školy', 'Thing at school'],
  ],
  natur: [
    ['ptak', 'Pták', 'Bird'],
    ['ryba', 'Ryba', 'Fish'],
    ['hmyz', 'Hmyz', 'Insect'],
    ['strom', 'Strom', 'Tree'],
    ['kvetina', 'Květina', 'Flower'],
    ['houba', 'Houba', 'Mushroom'],
    ['pocasi', 'Počasí', 'Weather'],
    ['nerost', 'Nerost nebo hornina', 'Rock or mineral'],
  ],
  kluriga: [
    ['neco-cerveneho', 'Něco červeného', 'Something red'],
    ['neco-kulateho', 'Něco kulatého', 'Something round'],
    ['neco-studeneho', 'Něco studeného', 'Something cold'],
    ['neco-hlasiteho', 'Něco hlasitého', 'Something loud'],
    ['v-batohu', 'Co najdeš v batohu', 'Something in a backpack'],
    ['duvod-zpozdeni', 'Důvod zpoždění', 'Excuse for being late'],
    ['superschopnost', 'Superschopnost', 'Superpower'],
    ['dlouhe-slovo', 'Slovo delší než 8 písmen', 'Long word'],
    ['vino', 'Víno nebo lihovina', 'Wine or spirits', false],
  ],
};

/** Czech theme names, in the order of the Swedish MVP themes (native review: OQ-227). */
export const CS_THEME_NAMES: Readonly<Partial<Record<ThemeId, string>>> = {
  klassiker: 'Klasika',
  sverige: 'Česko',
  mat: 'Jídlo a pití',
  kultur: 'Kultura',
  sport: 'Sport',
  vardag: 'Každodenní život',
  natur: 'Příroda',
  kluriga: 'Zábavné a záludné',
};
