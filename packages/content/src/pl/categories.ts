import type { ThemeId } from '../categories';
import type { DictionaryType } from '../types';

/** [slug, Polish name, English name, family-safe (default true)] */
export type PlRow = readonly [string, string, string, boolean?];

/** Polish dictionaries behind "known word" per library id (BJ-427, BJ-428). */
export const PL_DICTS: Readonly<Record<string, DictionaryType>> = {
  'klassiker.panstwo': 'land',
  'klassiker.miasto': 'stad',
  'klassiker.imie': 'fornamn',
  'klassiker.zwierze': 'djur',
  'klassiker.roslina': 'vaxt',
  'klassiker.zawod': 'yrke',
  'klassiker.rzeka': 'rzeka',
  'klassiker.kolor': 'farg',
  'sverige.miasto-polskie': 'polsk-ort',
  'sverige.wojewodztwo': 'wojewodztwo',
  'sverige.stolica': 'huvudstad',
  'mat.owoc': 'frukt',
  'mat.warzywo': 'gronsak',
  'mat.napoj': 'dryck',
  'kultur.instrument': 'instrument',
  'sport.sport': 'sport',
  'vardag.ubranie': 'klader',
  'vardag.czesc-ciala': 'kroppsdel',
  'natur.ptak': 'fagel',
  'natur.ryba': 'fisk',
  'natur.owad': 'insekt',
  'natur.grzyb': 'svamp',
};

/**
 * The Polish category library (BJ-428). Theme ids are shared with the Swedish library (`sverige`
 * holds the home-country theme, named "Polska"). Ids are `<theme>.<slug>` and stable. Names come
 * from the research dossier (§3.3) and need a native speaker's review (OQ-218).
 */
export const PL_ROWS: Readonly<Record<Exclude<ThemeId, 'skola'>, readonly PlRow[]>> = {
  klassiker: [
    ['panstwo', 'Państwo', 'Country'],
    ['miasto', 'Miasto', 'City'],
    ['imie', 'Imię', 'First name'],
    ['zwierze', 'Zwierzę', 'Animal'],
    ['roslina', 'Roślina', 'Plant'],
    ['rzecz', 'Rzecz', 'Thing'],
    ['zawod', 'Zawód', 'Job'],
    ['rzeka', 'Rzeka', 'River'],
    ['nazwisko', 'Nazwisko', 'Surname'],
    ['kolor', 'Kolor', 'Colour'],
  ],
  sverige: [
    ['miasto-polskie', 'Miasto w Polsce', 'Polish town'],
    ['wojewodztwo', 'Województwo', 'Voivodeship'],
    ['rzeka-polska', 'Rzeka w Polsce', 'Polish river'],
    ['gora', 'Góra lub pasmo górskie', 'Mountain or range'],
    ['potrawa-polska', 'Polska potrawa', 'Polish dish'],
    ['slawny-polak', 'Sławny Polak', 'Famous Pole'],
    ['region', 'Region lub kraina', 'Region'],
    ['tradycja', 'Tradycja lub zwyczaj', 'Custom or tradition'],
    ['stolica', 'Stolica', 'Capital city'],
    ['jezioro', 'Jezioro', 'Lake'],
  ],
  mat: [
    ['owoc', 'Owoc', 'Fruit'],
    ['warzywo', 'Warzywo', 'Vegetable'],
    ['napoj', 'Napój', 'Drink'],
    ['deser', 'Deser', 'Dessert'],
    ['przyprawa', 'Przyprawa', 'Spice'],
    ['ser', 'Ser', 'Cheese'],
    ['danie', 'Danie lub potrawa', 'Main course'],
    ['skladnik', 'Składnik ciasta', 'Baking ingredient'],
  ],
  kultur: [
    ['film', 'Film', 'Film'],
    ['ksiazka', 'Tytuł książki', 'Book title'],
    ['piosenka', 'Piosenka', 'Song'],
    ['instrument', 'Instrument muzyczny', 'Musical instrument'],
    ['postac-z-bajki', 'Postać z bajki', 'Fairy-tale character'],
    ['pisarz', 'Pisarz', 'Writer'],
    ['taniec', 'Taniec', 'Dance'],
    ['serial', 'Serial', 'TV series'],
  ],
  sport: [
    ['sport', 'Dyscyplina sportu', 'Sport'],
    ['sportowiec', 'Sławny sportowiec', 'Famous athlete'],
    ['klub', 'Klub piłkarski', 'Football team'],
    ['sprzet', 'Sprzęt sportowy', 'Sports gear'],
    ['gra', 'Gra planszowa', 'Board game'],
    ['olimpijska', 'Konkurencja olimpijska', 'Olympic event'],
    ['sport-zimowy', 'Sport zimowy', 'Winter sport'],
    ['stadion', 'Stadion lub hala', 'Stadium or arena'],
  ],
  vardag: [
    ['ubranie', 'Ubranie', 'Clothing'],
    ['mebel', 'Mebel', 'Furniture'],
    ['kuchnia', 'Rzecz w kuchni', 'Kitchen item'],
    ['pojazd', 'Pojazd', 'Vehicle'],
    ['sklep', 'Sklep', 'Shop'],
    ['czesc-ciala', 'Część ciała', 'Body part'],
    ['zabawka', 'Zabawka', 'Toy'],
    ['szkola', 'Rzecz w szkole', 'Thing at school'],
  ],
  natur: [
    ['ptak', 'Ptak', 'Bird'],
    ['ryba', 'Ryba', 'Fish'],
    ['owad', 'Owad', 'Insect'],
    ['drzewo', 'Drzewo', 'Tree'],
    ['kwiat', 'Kwiat', 'Flower'],
    ['grzyb', 'Grzyb', 'Mushroom'],
    ['pogoda', 'Zjawisko pogodowe', 'Weather'],
    ['mineral', 'Skała lub minerał', 'Rock or mineral'],
  ],
  kluriga: [
    ['cos-czerwonego', 'Coś czerwonego', 'Something red'],
    ['cos-okraglego', 'Coś okrągłego', 'Something round'],
    ['cos-zimnego', 'Coś zimnego', 'Something cold'],
    ['cos-glosnego', 'Coś głośnego', 'Something loud'],
    ['w-plecaku', 'Coś w plecaku', 'Something in a backpack'],
    ['wymowka', 'Wymówka na spóźnienie', 'Excuse for being late'],
    ['supermoc', 'Supermoc', 'Superpower'],
    ['dlugie-slowo', 'Długie słowo', 'Long word'],
    ['wino', 'Wino lub mocny alkohol', 'Wine or spirits', false],
  ],
};

/** Polish theme names, in the order of the Swedish MVP themes. */
export const PL_THEME_NAMES: Readonly<Record<Exclude<ThemeId, 'skola'>, string>> = {
  klassiker: 'Klasyka',
  sverige: 'Polska',
  mat: 'Jedzenie i picie',
  kultur: 'Kultura',
  sport: 'Sport',
  vardag: 'Życie codzienne',
  natur: 'Przyroda',
  kluriga: 'Zabawne i podchwytliwe',
};
