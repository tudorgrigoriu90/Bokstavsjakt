import type { SeasonSource } from '../sv/seasons';

/**
 * Polish seasonal event sets (BJ-428, OQ-217): free for everyone inside the window (Europe/Warsaw
 * calendar dates), permanent for Pro. Names are [Polish, English]. Wielkanoc follows Western
 * Easter (22 March to 25 April), so its window covers the whole range. Category ids are
 * `<setId>.<slug>`; never rename a slug once shipped. Polish labels need native review (OQ-218).
 */
export const PL_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'pl_wielkanoc',
    name: ['Wielkanoc', 'Easter'],
    description: [
      'Za darmo w okresie Wielkanocy: pisanki, koszyczek i wiosna dla wszystkich.',
      'Free around Easter: painted eggs, the Easter basket and spring for everyone.',
    ],
    from: [3, 15],
    to: [4, 27],
    folkOrnaments: true,
    rows: [
      ['potrawa', 'Potrawa wielkanocna', 'Easter food', null],
      ['koszyczek', 'Coś w koszyczku', 'Something in the Easter basket', null],
      ['kolor-pisanki', 'Kolor pisanki', 'Egg colour', 'farg'],
      ['kwiat', 'Wiosenny kwiat', 'Spring flower', null],
      ['zwierze', 'Zwierzę z gospodarstwa', 'Farm animal', 'djur'],
      ['ciasto', 'Ciasto lub słodycz', 'Cake or sweet', null],
      ['warzywo', 'Wiosenne warzywo', 'Spring vegetable', 'gronsak'],
      ['miasto', 'Miasto na wycieczkę', 'Town to visit', 'polsk-ort'],
    ],
  },
  {
    id: 'pl_niepodleglosc',
    name: ['Święto Niepodległości', 'Independence Day'],
    description: [
      'Za darmo wokół 11 listopada: polskie miasta, rzeki, góry i tradycje.',
      'Free around 11 November: Polish towns, rivers, mountains and traditions.',
    ],
    from: [11, 4],
    to: [11, 14],
    folkOrnaments: true,
    rows: [
      ['wojewodztwo', 'Województwo', 'Voivodeship', 'wojewodztwo'],
      ['miasto', 'Polskie miasto', 'Polish town', 'polsk-ort'],
      ['rzeka', 'Rzeka', 'River', 'rzeka'],
      ['postac', 'Postać historyczna', 'Historical figure', null],
      ['potrawa', 'Polska potrawa', 'Polish dish', null],
      ['gora', 'Polska góra', 'Polish mountain', null],
      ['symbol', 'Symbol narodowy', 'National symbol', null],
      ['taniec', 'Taniec ludowy', 'Folk dance', null],
    ],
  },
  {
    id: 'pl_andrzejki',
    name: ['Andrzejki', 'St Andrew’s Eve'],
    description: [
      'Za darmo przed Andrzejkami: wróżby, lanie wosku i imię przyszłej sympatii.',
      'Free before St Andrew’s Eve: fortunes, wax pouring and the name of a future sweetheart.',
    ],
    from: [11, 22],
    to: [11, 30],
    folkOrnaments: true,
    rows: [
      ['imie', 'Imię przyszłej sympatii', 'Name of a future sweetheart', 'fornamn'],
      ['wrozba', 'Wróżba lub przesąd', 'Fortune or superstition', null],
      ['ksztalt', 'Kształt z wosku', 'Wax shape', null],
      ['zawod', 'Zawód z wróżby', 'Job foretold', 'yrke'],
      ['miasto', 'Miasto, w którym zamieszkasz', 'Town you will live in', 'stad'],
      ['zwierze', 'Zwierzę z przesądu', 'Animal of omens', 'djur'],
      ['przekaska', 'Przekąska na imprezę', 'Party snack', null],
      ['taniec', 'Taniec', 'Dance', null],
    ],
  },
  {
    id: 'pl_wigilia',
    name: ['Wigilia', 'Christmas Eve'],
    description: [
      'Za darmo od Mikołajek do Trzech Króli: kolędy, prezenty i wigilijny stół.',
      'Free from St Nicholas Day to Epiphany: carols, presents and the Christmas Eve table.',
    ],
    from: [12, 6],
    to: [1, 6],
    folkOrnaments: true,
    rows: [
      ['potrawa', 'Potrawa wigilijna', 'Christmas Eve dish', null],
      ['koleda', 'Kolęda lub piosenka świąteczna', 'Carol or Christmas song', null],
      ['prezent', 'Prezent pod choinkę', 'Present under the tree', null],
      ['ozdoba', 'Ozdoba choinkowa', 'Tree decoration', null],
      ['ciasto', 'Świąteczne ciasto', 'Holiday cake', null],
      ['zwierze', 'Zimowe zwierzę', 'Winter animal', 'djur'],
      ['napoj', 'Ciepły napój', 'Hot drink', 'dryck'],
      ['ubranie', 'Zimowe ubranie', 'Winter clothing', 'klader'],
    ],
  },
];
