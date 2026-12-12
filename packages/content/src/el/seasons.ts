import type { SeasonSource } from '../sv/seasons';

/**
 * Greek seasonal event sets (BJ-436, OQ-70): free for everyone inside the window (Europe/Athens
 * calendar dates), permanent for Pro. Names are [Greek, English]. Πάσχα moves every year: the
 * Church of Greece keeps the same Orthodox Easter as Romania (4 April to 8 May, 1900–2099), so the
 * window is Romania's (coordinator decision 13). Ids start with `el_` so they never collide with
 * another country's sets; category ids are `<setId>.<slug>`; never rename a slug once shipped.
 * The Greek names are proposals for the native reviewer (OQ-235).
 */
export const EL_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'el_25martiou',
    name: ['25η Μαρτίου', 'Independence Day'],
    description: [
      'Δωρεάν για την εθνική επέτειο: ήρωες, πόλεις, νησιά και παραδόσεις.',
      'Free around National Day: heroes, towns, islands and traditions.',
    ],
    from: [3, 18],
    to: [3, 26],
    folkOrnaments: true,
    rows: [
      ['iroas', 'Ήρωας του 1821', 'Hero of 1821', null],
      ['poli', 'Ελληνική πόλη ή χωριό', 'Greek town or village', 'ellinikos-topos'],
      ['nisi', 'Ελληνικό νησί', 'Greek island', 'nisi'],
      ['vouno', 'Βουνό', 'Mountain', null],
      ['nomos', 'Νομός', 'Regional unit', 'nomos'],
      ['fagito', 'Παραδοσιακό φαγητό', 'Traditional dish', null],
      ['symvolo', 'Εθνικό σύμβολο', 'National symbol', null],
      ['choros', 'Παραδοσιακός χορός', 'Folk dance', null],
    ],
  },
  {
    id: 'el_pascha',
    name: ['Πάσχα', 'Easter'],
    description: [
      'Δωρεάν τον Απρίλιο και τον Μάιο: κόκκινα αυγά, τσουρέκι και Πάσχα στο χωριό.',
      'Free in April and May: red eggs, sweet bread and Easter in the village.',
    ],
    from: [4, 1],
    to: [5, 10],
    folkOrnaments: true,
    rows: [
      ['fagito', 'Πασχαλινό φαγητό', 'Easter food', null],
      ['chroma-avgou', 'Χρώμα αυγού', 'Egg colour', 'farg'],
      ['glyko', 'Πασχαλινό γλυκό', 'Easter sweet', null],
      ['louloudi', 'Ανοιξιάτικο λουλούδι', 'Spring flower', 'blomma'],
      ['zoo', 'Ζώο της φάρμας', 'Farm animal', 'djur'],
      ['ekklisia', 'Κάτι στην εκκλησία', 'Something in a church', null],
      ['lachaniko', 'Ανοιξιάτικο λαχανικό', 'Spring vegetable', 'gronsak'],
      ['chorio', 'Χωριό για το Πάσχα', 'Village to visit', 'ellinikos-topos'],
    ],
  },
  {
    id: 'el_28oktovriou',
    name: ['28η Οκτωβρίου', 'Ohi Day'],
    description: [
      'Δωρεάν για την εθνική επέτειο: ιστορία, πόλεις, ποτάμια και τραγούδια.',
      'Free around National Day: history, towns, rivers and songs.',
    ],
    from: [10, 21],
    to: [10, 29],
    folkOrnaments: true,
    rows: [
      ['poli', 'Ελληνική πόλη', 'Greek town', 'ellinikos-topos'],
      ['potami', 'Ποτάμι ή λίμνη', 'River or lake', 'vatten'],
      ['prosopo', 'Ιστορικό πρόσωπο', 'Historical figure', null],
      ['chora', 'Χώρα', 'Country', 'land'],
      ['vouno', 'Βουνό', 'Mountain', null],
      ['fagito', 'Παραδοσιακό φαγητό', 'Traditional dish', null],
      ['tragoudi', 'Τραγούδι', 'Song', null],
      ['epaggelma', 'Επάγγελμα άλλων εποχών', 'Old trade', 'yrke'],
    ],
  },
  {
    id: 'el_christougenna',
    name: ['Χριστούγεννα', 'Christmas'],
    description: [
      'Δωρεάν από του Αγίου Νικολάου ως του Αγίου Ιωάννη: κάλαντα, δώρα και μελομακάρονα.',
      'Free from St Nicholas to St John: carols, presents and honey cookies.',
    ],
    from: [12, 6],
    to: [1, 7],
    folkOrnaments: true,
    rows: [
      ['kalanta', 'Κάλαντα ή γιορτινό τραγούδι', 'Carol or song', null],
      ['doro', 'Δώρο', 'Present', null],
      ['fagito', 'Γιορτινό φαγητό', 'Festive food', null],
      ['glyko', 'Γιορτινό γλυκό', 'Holiday sweet', null],
      ['stolidi', 'Στολίδι', 'Decoration', null],
      ['zoo', 'Ζώο του χειμώνα', 'Winter animal', 'djur'],
      ['poto', 'Ζεστό ρόφημα', 'Hot drink', 'dryck'],
      ['onoma', 'Όνομα με γιορτή τον χειμώνα', 'Name with a winter name day', 'fornamn'],
    ],
  },
];
