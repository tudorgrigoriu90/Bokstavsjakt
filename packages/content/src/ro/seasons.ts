import type { SeasonSource } from '../sv/seasons';

/**
 * Romanian seasonal event sets (BJ-357, OQ-70): free for everyone inside the window (Europe/
 * Bucharest calendar dates), permanent for Pro. Names are [Romanian, English]. Paște moves every
 * year (Orthodox Easter falls between 4 April and 8 May), so its window covers the whole range.
 * Category ids are `<setId>.<slug>`; never rename a slug once shipped.
 */
export const RO_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'sezon_martisor',
    name: ['Mărțișor', 'Mărțișor'],
    description: [
      'Gratuit în martie: primăvară, flori și mărțișoare pentru toată lumea.',
      'Free in March: spring, flowers and mărțișor charms for everyone.',
    ],
    from: [3, 1],
    to: [3, 31],
    folkOrnaments: true,
    rows: [
      ['floare-primavara', 'Floare de primăvară', 'Spring flower', 'blomma'],
      ['martisor', 'Formă de mărțișor', 'Mărțișor charm shape', null],
      ['cadou', 'Cadou de 8 Martie', 'Women’s Day gift', null],
      ['pasare', 'Pasăre călătoare', 'Migrating bird', 'fagel'],
      ['culoare', 'Culoare de primăvară', 'Spring colour', 'farg'],
      ['pom', 'Pom înflorit', 'Blossoming tree', 'trad'],
      ['vreme', 'Vreme de primăvară', 'Spring weather', null],
      ['basm', 'Personaj de basm', 'Folk-tale hero', null],
    ],
  },
  {
    id: 'sezon_paste',
    name: ['Paște', 'Easter'],
    description: [
      'Gratuit în aprilie și mai: ouă roșii, cozonac și drumuri la bunici.',
      'Free in April and May: red eggs, sweet bread and trips to the grandparents.',
    ],
    from: [4, 1],
    to: [5, 10],
    folkOrnaments: true,
    rows: [
      ['mancare', 'Mâncare de Paște', 'Easter food', null],
      ['culoare-ou', 'Culoare de ou', 'Egg colour', 'farg'],
      ['dulce', 'Dulce de Paște', 'Easter sweet', null],
      ['gradina', 'Floare din grădină', 'Garden flower', 'blomma'],
      ['ferma', 'Animal de la fermă', 'Farm animal', 'djur'],
      ['biserica', 'Ceva din biserică', 'Something in a church', null],
      ['leguma', 'Legumă de primăvară', 'Spring vegetable', 'gronsak'],
      ['oras', 'Oraș de vizitat', 'Town to visit', 'rumansk-ort'],
    ],
  },
  {
    id: 'sezon_1decembrie',
    name: ['1 Decembrie', 'Great Union Day'],
    description: [
      'Gratuit de Ziua Națională: orașe, râuri, munți și tradiții românești.',
      'Free around National Day: Romanian towns, rivers, mountains and traditions.',
    ],
    from: [11, 20],
    to: [12, 5],
    folkOrnaments: true,
    rows: [
      ['judet', 'Județ de vizitat', 'County to visit', 'judet'],
      ['oras', 'Oraș românesc', 'Town for Union Day', 'rumansk-ort'],
      ['rau', 'Râu sau lac românesc', 'Romanian river or lake', 'vatten'],
      ['personalitate', 'Personalitate istorică', 'Historical figure', null],
      ['mancare', 'Mâncare tradițională', 'Traditional dish', null],
      ['munte', 'Munte din Carpați', 'Carpathian mountain', null],
      ['simbol', 'Simbol național', 'National symbol', null],
      ['dans', 'Dans popular', 'Folk dance', null],
    ],
  },
  {
    id: 'sezon_craciun',
    name: ['Crăciun', 'Christmas'],
    description: [
      'Gratuit de Moș Nicolae până de Sfântul Ion: colinde, cadouri și cozonac.',
      'Free from St Nicholas to St John: carols, presents and sweet bread.',
    ],
    from: [12, 6],
    to: [1, 7],
    folkOrnaments: true,
    rows: [
      ['colind', 'Colind sau cântec de iarnă', 'Carol or winter song', null],
      ['cadou', 'Cadou sub brad', 'Present under the tree', null],
      ['mancare', 'Mâncare de Crăciun', 'Christmas food', null],
      ['dulce', 'Dulce de sărbători', 'Holiday sweet', null],
      ['ornament', 'Ornament de brad', 'Tree decoration', null],
      ['animal', 'Animal de iarnă', 'Winter animal', 'djur'],
      ['bautura', 'Băutură caldă', 'Hot drink', 'dryck'],
      ['haina', 'Haină de iarnă', 'Winter clothing', 'klader'],
    ],
  },
];
