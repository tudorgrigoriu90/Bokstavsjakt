import type { LibraryRow } from '../country';
import type { ThemeId } from '../themes';
import type { DictionaryType } from '../types';

/**
 * Greek dictionaries behind "known word" per library id (BJ-435, BJ-436). Categories without a
 * dictionary (Πράγμα, Ταινία …) are judged by the players.
 */
export const EL_DICTS: Readonly<Record<string, DictionaryType>> = {
  'klassiker.onoma': 'fornamn',
  'klassiker.zoo': 'djur',
  'klassiker.fyto': 'vaxt',
  'klassiker.epaggelma': 'yrke',
  'klassiker.poli': 'stad',
  'klassiker.chora': 'land',
  'klassiker.fagito': 'fagito',
  'klassiker.chroma': 'farg',
  'klassiker.potami-limni': 'vatten',
  'klassiker.protevousa': 'huvudstad',
  'sverige.elliniki-poli': 'ellinikos-topos',
  'sverige.nomos': 'nomos',
  'sverige.nisi': 'nisi',
  'mat.frouto': 'frukt',
  'mat.lachaniko': 'gronsak',
  'mat.poto': 'dryck',
  'mat.bachariko': 'krydda',
  'kultur.mousiko-organo': 'instrument',
  'sport.athlima': 'sport',
  'vardag.roucho': 'klader',
  'vardag.meros-somatos': 'kroppsdel',
  'natur.pouli': 'fagel',
  'natur.psari': 'fisk',
  'natur.entomo': 'insekt',
  'natur.dentro': 'trad',
  'natur.louloudi': 'blomma',
};

/**
 * The Greek category library (FR-162, BJ-436): the columns of "Όνομα, Ζώο, Φυτό, Πράγμα" first,
 * as the Greek rule pages describe the game (research dossier of BJ-435, section 3), then the
 * shared themes; `sverige` is the home-country theme, named "Ελλάδα". Ids are `<theme>.<slug>`
 * with ASCII slugs and never change. The Greek names are proposals for the native reviewer
 * (OQ-235).
 */
export const EL_ROWS: Readonly<Partial<Record<ThemeId, readonly LibraryRow[]>>> = {
  klassiker: [
    ['onoma', 'Όνομα', 'First name'],
    ['zoo', 'Ζώο', 'Animal'],
    ['fyto', 'Φυτό', 'Plant'],
    ['pragma', 'Πράγμα', 'Thing'],
    ['epaggelma', 'Επάγγελμα', 'Job'],
    ['poli', 'Πόλη', 'City'],
    ['chora', 'Χώρα', 'Country'],
    ['fagito', 'Φαγητό', 'Food'],
    ['eponymo', 'Επώνυμο', 'Surname'],
    ['chroma', 'Χρώμα', 'Colour'],
    ['potami-limni', 'Ποτάμι ή λίμνη', 'River or lake'],
    ['protevousa', 'Πρωτεύουσα', 'Capital city'],
  ],
  sverige: [
    ['elliniki-poli', 'Ελληνική πόλη ή χωριό', 'Greek town or village'],
    ['nomos', 'Νομός', 'Regional unit (prefecture)'],
    ['nisi', 'Ελληνικό νησί', 'Greek island'],
    ['vouno', 'Βουνό', 'Mountain or range'],
    ['elliniko-fagito', 'Ελληνικό φαγητό', 'Greek dish'],
    ['diasimos-ellinas', 'Διάσημος Έλληνας ή Ελληνίδα', 'Famous Greek'],
    ['ethimo', 'Έθιμο ή παράδοση', 'Custom or tradition'],
    ['mythologia', 'Θεός ή ήρωας της μυθολογίας', 'God or hero of mythology'],
  ],
  mat: [
    ['frouto', 'Φρούτο', 'Fruit'],
    ['lachaniko', 'Λαχανικό', 'Vegetable'],
    ['poto', 'Ποτό', 'Drink'],
    ['glyko', 'Γλυκό', 'Dessert'],
    ['bachariko', 'Μπαχαρικό ή βότανο', 'Spice or herb'],
    ['tyri', 'Τυρί', 'Cheese'],
    ['kyrio-piato', 'Κυρίως πιάτο', 'Main course'],
    ['yliko', 'Υλικό για γλυκό', 'Baking ingredient'],
  ],
  kultur: [
    ['tainia', 'Ταινία', 'Film'],
    ['vivlio', 'Τίτλος βιβλίου', 'Book title'],
    ['tragoudi', 'Τραγούδι', 'Song'],
    ['mousiko-organo', 'Μουσικό όργανο', 'Musical instrument'],
    ['iroas-paramythiou', 'Ήρωας παραμυθιού', 'Fairy-tale character'],
    ['syggrafeas', 'Συγγραφέας', 'Writer'],
    ['choros', 'Χορός', 'Dance'],
    ['seira', 'Τηλεοπτική σειρά', 'TV series'],
    ['tragoudistis', 'Τραγουδιστής ή τραγουδίστρια', 'Singer'],
  ],
  sport: [
    ['athlima', 'Άθλημα', 'Sport'],
    ['athlitis', 'Διάσημος αθλητής', 'Famous athlete'],
    ['omada', 'Ποδοσφαιρική ομάδα', 'Football team'],
    ['exoplismos', 'Αθλητικός εξοπλισμός', 'Sports gear'],
    ['epitrapezio', 'Επιτραπέζιο παιχνίδι', 'Board game'],
    ['olympiako', 'Ολυμπιακό αγώνισμα', 'Olympic event'],
    ['cheimerino', 'Χειμερινό άθλημα', 'Winter sport'],
    ['gipedo', 'Γήπεδο ή στάδιο', 'Stadium or arena'],
  ],
  vardag: [
    ['roucho', 'Ρούχο', 'Clothing'],
    ['epiplo', 'Έπιπλο', 'Furniture'],
    ['kouzina', 'Κάτι στην κουζίνα', 'Kitchen item'],
    ['ochima', 'Όχημα', 'Vehicle'],
    ['magazi', 'Μαγαζί', 'Shop'],
    ['meros-somatos', 'Μέρος του σώματος', 'Body part'],
    ['paichnidi', 'Παιχνίδι', 'Toy or game'],
    ['scholeio', 'Κάτι από το σχολείο', 'Thing at school'],
  ],
  natur: [
    ['pouli', 'Πουλί', 'Bird'],
    ['psari', 'Ψάρι', 'Fish'],
    ['entomo', 'Έντομο', 'Insect'],
    ['dentro', 'Δέντρο', 'Tree'],
    ['louloudi', 'Λουλούδι', 'Flower'],
    ['manitari', 'Μανιτάρι', 'Mushroom'],
    ['kairos', 'Καιρικό φαινόμενο', 'Weather'],
    ['petroma', 'Πέτρωμα ή ορυκτό', 'Rock or mineral'],
  ],
  kluriga: [
    ['kati-kokkino', 'Κάτι κόκκινο', 'Something red'],
    ['kati-strogylo', 'Κάτι στρογγυλό', 'Something round'],
    ['kati-krio', 'Κάτι κρύο', 'Something cold'],
    ['kati-thoryvodes', 'Κάτι θορυβώδες', 'Something loud'],
    ['sto-sakidio', 'Κάτι στο σακίδιο', 'Something in a backpack'],
    ['dikaiologia', 'Δικαιολογία για καθυστέρηση', 'Excuse for being late'],
    ['yperdynami', 'Υπερδύναμη', 'Superpower'],
    ['megali-lexi', 'Μεγάλη λέξη', 'Long word'],
    ['den-pianetai', 'Κάτι που δεν πιάνεται', 'Something you cannot touch'],
    ['krasi', 'Κρασί ή ποτό', 'Wine or spirits', false],
  ],
};

/** Greek theme names. */
export const EL_THEME_NAMES: Readonly<Partial<Record<ThemeId, string>>> = {
  klassiker: 'Κλασικές',
  sverige: 'Ελλάδα',
  mat: 'Φαγητό και ποτό',
  kultur: 'Πολιτισμός',
  sport: 'Αθλητισμός',
  vardag: 'Καθημερινή ζωή',
  natur: 'Φύση',
  kluriga: 'Αστείες και δύσκολες',
};
