import type { SeasonSource } from '../sv/seasons';

/**
 * Czech seasonal event sets (BJ-432, OQ-70): free for everyone inside the window (Europe/Prague
 * calendar dates), permanent for Pro. Names are [Czech, English]. Easter (Velikonoce) moves every
 * year, so its window covers the whole range (research dossier: 15 March to 30 April). The
 * windows are the coordinator's decision 11; the names and rows await a native speaker's review
 * (OQ-227). Category ids are `<setId>.<slug>`; never rename a slug once shipped.
 */
export const CS_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'cs_velikonoce',
    name: ['Velikonoce', 'Easter'],
    description: [
      'Zdarma od poloviny března do konce dubna: kraslice, pomlázka a jaro pro všechny.',
      'Free from mid-March to the end of April: painted eggs, willow whips and spring for everyone.',
    ],
    from: [3, 15],
    to: [4, 30],
    folkOrnaments: true,
    rows: [
      ['jidlo', 'Velikonoční jídlo', 'Easter food', null],
      ['barva-kraslice', 'Barva kraslice', 'Egg colour', 'farg'],
      ['zvire', 'Mládě nebo zvíře na statku', 'Young or farm animal', 'djur'],
      ['kvetina', 'Jarní květina', 'Spring flower', null],
      ['zvyk', 'Velikonoční zvyk', 'Easter custom', null],
      ['sladkost', 'Velikonoční sladkost', 'Easter sweet', null],
      ['ptak', 'Tažný pták', 'Migrating bird', 'fagel'],
      ['mesto', 'Město na výlet', 'Town to visit', 'cesky-ort'],
    ],
  },
  {
    id: 'cs_statnost',
    name: ['Den české státnosti', 'Czech Statehood Day'],
    description: [
      'Zdarma kolem svátku svatého Václava: česká města, řeky, hory a historie.',
      'Free around St Wenceslas Day: Czech towns, rivers, mountains and history.',
    ],
    from: [9, 20],
    to: [9, 30],
    folkOrnaments: true,
    rows: [
      ['mesto', 'České město', 'Czech town', 'cesky-ort'],
      ['kraj', 'Kraj', 'Czech region', 'kraj'],
      ['reka', 'Řeka nebo jezero', 'River or lake', 'vatten'],
      ['hory', 'Hory nebo pohoří', 'Mountain or range', 'ceske-hory'],
      ['osobnost', 'Historická osobnost', 'Historical figure', null],
      ['hrad', 'Hrad nebo zámek', 'Castle or chateau', null],
      ['jidlo', 'Tradiční jídlo', 'Traditional dish', null],
      ['symbol', 'Státní symbol', 'National symbol', null],
    ],
  },
  {
    id: 'cs_mikulas',
    name: ['Mikuláš', 'St Nicholas'],
    description: [
      'Zdarma do svatého Mikuláše: čerti, andělé a balíčky s dobrotami.',
      'Free until St Nicholas: devils, angels and bags of treats.',
    ],
    from: [11, 28],
    to: [12, 6],
    folkOrnaments: false,
    rows: [
      ['dobrota', 'Dobrota v balíčku', 'Treat in the bag', null],
      ['ovoce', 'Ovoce', 'Fruit', 'frukt'],
      ['basnicka', 'Básnička nebo písnička', 'Rhyme or song', null],
      ['postava', 'Pohádková postava', 'Fairy-tale character', null],
      ['zlobeni', 'Za co se zlobí', 'Something naughty', null],
      ['jmeno', 'Jméno', 'First name', 'fornamn'],
      ['zvire', 'Zimní zvíře', 'Winter animal', 'djur'],
      ['barva', 'Barva', 'Colour', 'farg'],
    ],
  },
  {
    id: 'cs_vanoce',
    name: ['Vánoce', 'Christmas'],
    description: [
      'Zdarma od svatého Mikuláše do Tří králů: cukroví, koledy a dárky pod stromečkem.',
      'Free from St Nicholas to Epiphany: Christmas biscuits, carols and presents under the tree.',
    ],
    from: [12, 7],
    to: [1, 6],
    folkOrnaments: true,
    rows: [
      ['koleda', 'Koleda nebo zimní píseň', 'Carol or winter song', null],
      ['darek', 'Dárek pod stromeček', 'Present under the tree', null],
      ['jidlo', 'Vánoční jídlo', 'Christmas food', null],
      ['cukrovi', 'Vánoční cukroví', 'Christmas biscuit', null],
      ['ozdoba', 'Ozdoba na stromeček', 'Tree decoration', null],
      ['zvire', 'Zimní zvíře', 'Winter animal', 'djur'],
      ['zimni-sport', 'Zimní sport', 'Winter sport', 'sport'],
      ['zvyk', 'Vánoční zvyk', 'Christmas custom', null],
    ],
  },
];
