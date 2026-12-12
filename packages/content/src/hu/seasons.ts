import type { SeasonSource } from '../sv/seasons';

/**
 * Hungarian seasonal event sets (BJ-440, OQ-70): free for everyone inside the window (Europe/
 * Budapest calendar dates), permanent for Pro. Names are [Hungarian, English]. The days are public
 * holidays of the Labour Code (2012. évi I. törvény 102. §). Húsvét moves every year (Western
 * Easter: Good Friday falls between 20 March and 23 April, Easter Monday between 23 March and
 * 26 April), so its fixed window covers the whole range, as Romania's Paște does. Október 23. is a
 * day of remembrance: sober categories and no folk ornaments. Ids start with `hu_` so they never
 * collide with another country's sets. Category ids are `<setId>.<slug>`; never rename a slug once
 * shipped. Labels follow the research dossier and await native review (OQ-248).
 */
export const HU_SEASON_SOURCES: readonly SeasonSource[] = [
  {
    id: 'hu_marcius15',
    name: ['Március 15.', '15 March'],
    description: [
      'Ingyenes március 15. körül: 1848, költők és a nemzeti színek.',
      'Free around 15 March: 1848, poets and the national colours.',
    ],
    from: [3, 8],
    to: [3, 16],
    folkOrnaments: true,
    rows: [
      ['magyar-varos', 'Magyar városnév', 'Hungarian town name', 'ungersk-ort'],
      ['kolto', 'Költő vagy író', 'Poet or writer', null],
      ['tortenelmi-szemely', 'Történelmi személy', 'Historical figure', null],
      ['vers', 'Vers vagy dal', 'Poem or song', null],
      ['ferfinev', 'Férfinév', 'Man’s name', 'pojknamn'],
      ['noi-nev', 'Női név', 'Woman’s name', 'flicknamn'],
      ['nemzeti-szin', 'Valami piros, fehér vagy zöld', 'Something red, white or green', null],
      ['magyar-viz', 'Magyar folyó vagy patak', 'Hungarian river or stream', 'vatten'],
    ],
  },
  {
    id: 'hu_husvet',
    name: ['Húsvét', 'Easter'],
    description: [
      'Ingyenes húsvét idején: tavasz, locsolkodás és piros tojás.',
      'Free around Easter: spring, sprinkling and red eggs.',
    ],
    from: [3, 20],
    to: [4, 27],
    folkOrnaments: true,
    rows: [
      ['tavaszi-allat', 'Tavaszi állat', 'Spring animal', 'djur'],
      ['tavaszi-virag', 'Tavaszi virág', 'Spring flower', 'blomma'],
      ['husveti-etel', 'Húsvéti étel', 'Easter food', null],
      ['locsolkodas', 'Valami a locsolkodáshoz', 'Something for sprinkling', null],
      ['enekesmadar', 'Énekesmadár', 'Songbird', 'fagel'],
      ['tojasszin', 'Tojásfestő szín', 'Egg-dyeing colour', 'farg'],
      ['tavasz', 'Tavaszi dolog', 'Something spring-like', null],
      ['lanynev', 'Lánynév', 'Girl’s first name', 'flicknamn'],
    ],
  },
  {
    id: 'hu_augusztus20',
    name: ['Augusztus 20.', 'St Stephen’s Day'],
    description: [
      'Ingyenes az államalapítás ünnepén: települések, új kenyér és tűzijáték.',
      'Free around the state foundation day: towns, new bread and fireworks.',
    ],
    from: [8, 13],
    to: [8, 21],
    folkOrnaments: true,
    rows: [
      ['magyar-telepules', 'Magyar település', 'Hungarian settlement', 'ungersk-ort'],
      ['varmegyenev', 'Vármegyenév', 'County name', 'varmegye'],
      ['unnepi-etel', 'Ünnepi étel', 'Festive dish', null],
      ['pekaru', 'Pékáru', 'Bakery item', null],
      ['kiraly', 'Király vagy történelmi személy', 'King or historical figure', null],
      ['nepviselet', 'Népviselet', 'Folk costume', null],
      ['tuzijatek', 'Valami a tűzijátékon', 'Something in the fireworks', null],
      ['hegy', 'Hegy', 'Mountain', null],
    ],
  },
  {
    id: 'hu_oktober23',
    name: ['Október 23.', '23 October'],
    description: [
      'Ingyenes október 23. körül: emlékezés 1956-ra, helyek és történelem.',
      'Free around 23 October: remembering 1956, places and history.',
    ],
    from: [10, 16],
    to: [10, 24],
    folkOrnaments: false,
    rows: [
      ['magyar-helyseg', 'Magyar helységnév', 'Hungarian place name', 'ungersk-ort'],
      ['tortenelmi-esemeny', 'Történelmi esemény', 'Historical event', null],
      ['budapesti-hely', 'Budapesti utca vagy tér', 'Street or square in Budapest', null],
      ['emlekmu', 'Emlékmű vagy szobor', 'Memorial or statue', null],
      ['utonev', 'Utónév', 'Given name', 'fornamn'],
      ['ujsag', 'Újság vagy folyóirat', 'Newspaper or magazine', null],
      ['mesterseg', 'Mesterség', 'Trade or craft', 'yrke'],
      ['zaszlo', 'Valami egy zászlón', 'Something on a flag', null],
    ],
  },
  {
    id: 'hu_karacsony',
    name: ['Karácsony', 'Christmas'],
    description: [
      'Ingyenes Mikulástól vízkeresztig: ajándékok, bejgli és karácsonyi dalok.',
      'Free from St Nicholas to Epiphany: presents, poppy-seed rolls and carols.',
    ],
    from: [12, 6],
    to: [1, 6],
    folkOrnaments: true,
    rows: [
      ['karacsonyi-etel', 'Karácsonyi étel', 'Christmas food', null],
      ['sutemeny', 'Sütemény vagy édesség', 'Cake or sweet', null],
      ['ajandek', 'Ajándék', 'Present', null],
      ['karacsonyi-dal', 'Karácsonyi dal', 'Christmas song', null],
      ['fadisz', 'Valami a fán', 'Something on the tree', null],
      ['havas-sport', 'Sport jégen vagy havon', 'Sport on ice or snow', 'sport'],
      ['teli-ruha', 'Téli ruha', 'Winter clothing', 'klader'],
      ['erdei-allat', 'Erdei állat', 'Forest animal', 'djur'],
    ],
  },
];
