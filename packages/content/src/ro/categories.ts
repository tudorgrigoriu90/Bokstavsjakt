import type { ThemeId } from '../categories';
import type { DictionaryType } from '../types';

/** [slug, Romanian name, English name, family-safe (default true)] */
export type RoRow = readonly [string, string, string, boolean?];

/** Romanian dictionaries behind "✓ Cuvânt cunoscut" per library id (BJ-355). */
export const RO_DICTS: Readonly<Record<string, DictionaryType>> = {
  'klassiker.oras': 'stad',
  'klassiker.tara': 'land',
  'klassiker.rau-lac': 'vatten',
  'klassiker.animal': 'djur',
  'klassiker.planta': 'vaxt',
  'klassiker.prenume': 'fornamn',
  'klassiker.meserie': 'yrke',
  'klassiker.culoare': 'farg',
  'sverige.oras-romanesc': 'rumansk-ort',
  'sverige.judet': 'judet',
  'mat.fruct': 'frukt',
  'mat.leguma': 'gronsak',
  'mat.bautura': 'dryck',
  'mat.condiment': 'krydda',
  'kultur.instrument': 'instrument',
  'sport.sport': 'sport',
  'vardag.haina': 'klader',
  'vardag.vehicul': 'fordon',
  'vardag.parte-corp': 'kroppsdel',
  'natur.pasare': 'fagel',
  'natur.peste': 'fisk',
  'natur.insecta': 'insekt',
  'natur.copac': 'trad',
  'natur.floare': 'blomma',
  'natur.ciuperca': 'svamp',
};

/**
 * The Romanian category library (FR-162, BJ-290). Theme ids are shared with the Swedish library
 * (`sverige` holds the home-country theme, named "România"). Ids are `<theme>.<slug>` and stable.
 * Romanian text uses comma-below ș/ț (U+0219/U+021B), never the cedilla forms (OQ-38). `RO_DICTS`
 * links categories to the Romanian dictionaries (BJ-355).
 */
export const RO_ROWS: Readonly<Record<Exclude<ThemeId, 'skola'>, readonly RoRow[]>> = {
  klassiker: [
    ['oras', 'Oraș', 'City'],
    ['tara', 'Țară', 'Country'],
    ['rau-lac', 'Râu sau lac', 'River or lake'],
    ['animal', 'Animal', 'Animal'],
    ['planta', 'Plantă', 'Plant'],
    ['prenume', 'Prenume', 'First name'],
    ['meserie', 'Meserie', 'Job'],
    ['obiect', 'Obiect', 'Thing'],
    ['nume-familie', 'Nume de familie', 'Surname'],
    ['culoare', 'Culoare', 'Colour'],
  ],
  sverige: [
    ['oras-romanesc', 'Oraș din România', 'Romanian town'],
    ['judet', 'Județ', 'Romanian county'],
    ['rau-romanesc', 'Râu din România', 'Romanian river'],
    ['munte', 'Munte sau masiv', 'Mountain or range'],
    ['mancare-romaneasca', 'Mâncare românească', 'Romanian dish'],
    ['roman-celebru', 'Român celebru', 'Famous Romanian'],
    ['regiune', 'Regiune istorică', 'Historical region'],
    ['traditie', 'Tradiție sau obicei', 'Custom or tradition'],
  ],
  mat: [
    ['fruct', 'Fruct', 'Fruit'],
    ['leguma', 'Legumă', 'Vegetable'],
    ['bautura', 'Băutură', 'Drink'],
    ['desert', 'Desert', 'Dessert'],
    ['condiment', 'Condiment', 'Spice'],
    ['branza', 'Brânză', 'Cheese'],
    ['fel-principal', 'Fel principal', 'Main course'],
    ['ingredient', 'Ingredient de prăjitură', 'Baking ingredient'],
  ],
  kultur: [
    ['film', 'Film', 'Film'],
    ['carte', 'Titlu de carte', 'Book title'],
    ['cantec', 'Cântec', 'Song'],
    ['instrument', 'Instrument muzical', 'Musical instrument'],
    ['personaj', 'Personaj de poveste', 'Fairy-tale character'],
    ['scriitor', 'Scriitor', 'Writer'],
    ['dans', 'Dans', 'Dance'],
    ['serial', 'Serial TV', 'TV series'],
  ],
  sport: [
    ['sport', 'Sport', 'Sport'],
    ['sportiv', 'Sportiv celebru', 'Famous athlete'],
    ['echipa', 'Echipă de fotbal', 'Football team'],
    ['echipament', 'Echipament sportiv', 'Sports gear'],
    ['joc', 'Joc de societate', 'Board game'],
    ['olimpic', 'Probă olimpică', 'Olympic event'],
    ['sport-iarna', 'Sport de iarnă', 'Winter sport'],
    ['stadion', 'Stadion sau arenă', 'Stadium or arena'],
  ],
  vardag: [
    ['haina', 'Haină', 'Clothing'],
    ['mobila', 'Mobilă', 'Furniture'],
    ['bucatarie', 'Obiect din bucătărie', 'Kitchen item'],
    ['vehicul', 'Vehicul', 'Vehicle'],
    ['magazin', 'Magazin', 'Shop'],
    ['parte-corp', 'Parte a corpului', 'Body part'],
    ['jucarie', 'Jucărie', 'Toy'],
    ['scoala', 'Lucru de la școală', 'Thing at school'],
  ],
  natur: [
    ['pasare', 'Pasăre', 'Bird'],
    ['peste', 'Pește', 'Fish'],
    ['insecta', 'Insectă', 'Insect'],
    ['copac', 'Copac', 'Tree'],
    ['floare', 'Floare', 'Flower'],
    ['ciuperca', 'Ciupercă', 'Mushroom'],
    ['vreme', 'Fenomen meteo', 'Weather'],
    ['mineral', 'Piatră sau mineral', 'Rock or mineral'],
  ],
  kluriga: [
    ['ceva-rosu', 'Ceva roșu', 'Something red'],
    ['ceva-rotund', 'Ceva rotund', 'Something round'],
    ['ceva-rece', 'Ceva rece', 'Something cold'],
    ['ceva-zgomotos', 'Ceva zgomotos', 'Something loud'],
    ['in-rucsac', 'Ceva din rucsac', 'Something in a backpack'],
    ['scuza', 'Scuză pentru întârziere', 'Excuse for being late'],
    ['superputere', 'Superputere', 'Superpower'],
    ['cuvant-lung', 'Cuvânt lung', 'Long word'],
    ['vin', 'Vin sau băutură tare', 'Wine or spirits', false],
  ],
};

/** Romanian theme names, in the order of the Swedish MVP themes. */
export const RO_THEME_NAMES: Readonly<Record<Exclude<ThemeId, 'skola'>, string>> = {
  klassiker: 'Clasice',
  sverige: 'România',
  mat: 'Mâncare și băutură',
  kultur: 'Cultură',
  sport: 'Sport',
  vardag: 'Viața de zi cu zi',
  natur: 'Natură',
  kluriga: 'Amuzante și dificile',
};

/** The 8 classic categories a new Romanian room starts with (mirrors PRD §6.2). */
export const RO_DEFAULT_CATEGORY_IDS: readonly string[] = Object.freeze([
  'klassiker.oras',
  'klassiker.tara',
  'klassiker.rau-lac',
  'klassiker.animal',
  'klassiker.planta',
  'klassiker.prenume',
  'klassiker.meserie',
  'klassiker.obiect',
]);
