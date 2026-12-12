// Builds every candidate list in lists/ from raw/ (and lists/_intermediate/ produced by the Python
// extractors), and writes lists/_stats.json + lists/_stats.md (counts per cleaning step, entries per
// starting letter, 15 seeded random samples). No entry is typed by hand.
// Usage: node scripts/build-lists.mjs <elDir>
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import {
  ALPHABET,
  clean,
  fold,
  firstLetter as _firstLetter,
  perLetter,
  readBindings,
  sample,
  writeList,
} from './lib.mjs';

const root = process.argv[2];
const RETRIEVED = '2026-12-11';
const stats = {};
function emit(name, header, labels, opts = {}, note = '') {
  const { out, steps } = clean(labels, opts);
  writeList(root, name, header, out);
  stats[name] = { source: header[0], note, steps, perLetter: perLetter(out), samples: sample(out) };
  return out;
}
const tsv = (p) =>
  readFileSync(join(root, p), 'utf8')
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split('\t'));

// ---------------------------------------------------------------- ELSTAT settlements
const elstat = tsv('lists/_intermediate/elstat-oikismoi.tsv').map(
  ([code, name, article, latin, pop]) => ({ code, name, article, latin, pop: Number(pop || 0) }),
);
const ELSTAT_HEAD =
  'ELSTAT, Μητρώο Δήμων, Κοινοτήτων & Οικισμών (ενημέρωση 31/12/2025) + Απογραφή 2021, μόνιμος πληθυσμός κατά οικισμό; reuse with attribution (ELSTAT copyright and re-use policy)';
emit(
  'elstat-oikismoi',
  [ELSTAT_HEAD, `all settlement names, official form, article dropped; retrieved ${RETRIEVED}`],
  elstat.map((e) => e.name),
  { keepComma: true },
);
emit(
  'elstat-oikismoi-pop200',
  [
    ELSTAT_HEAD,
    `settlements with at least 200 permanent residents in 2021; retrieved ${RETRIEVED}`,
  ],
  elstat.filter((e) => e.pop >= 200).map((e) => e.name),
  { keepComma: true },
);

// Everyday (demotic) variants, derived from the official form with the ending that ELSTAT's own
// Latin-character column shows (Αθήναι/Athina → Αθήνα, Αχαρναί/Acharnes → Αχαρνές,
// Μεσοχώριον/Messochori → Μεσοχώρι, Ηράκλειον/Iraklio → Ηράκλειο, Τρίπολις/Tripoli → Τρίπολη,
// Πειραιεύς/Pireas → Πειραιάς). Accent position is not adjusted (the game folds accents).
const RULES = [
  [/ιον$/, /[^o]i$/i, 'ι'],
  [/ίον$/, /[^o]i$/i, 'ί'],
  [/ιον$/, /io$/i, 'ιο'],
  [/ίον$/, /io$/i, 'ίο'],
  [/ον$/, /o$/i, 'ο'],
  [/όν$/, /o$/i, 'ό'],
  [/αι$/, /es$/i, 'ες'],
  [/αί$/, /es$/i, 'ές'],
  [/αι$/, /a$/i, 'α'],
  [/αί$/, /a$/i, 'ά'],
  [/ις$/, /i$/i, 'η'],
  [/ίς$/, /i$/i, 'ή'],
  [/ιεύς$/, /as$/i, 'ιάς'],
  [/εύς$/, /[ei]as$/i, 'έας'],
  [/ών$/, /onas$/i, 'ώνας'],
  [/ων$/, /onas$/i, 'ωνας'],
];
function demotic(name, latin) {
  const g = name.split(' '),
    l = latin
      .replace(/\s*\(.*$/, '')
      .trim()
      .split(/\s+/);
  if (g.length !== l.length) return null;
  let changed = false;
  const out = g.map((w, i) => {
    for (const [end, lat, rep] of RULES)
      if (end.test(w) && lat.test(l[i])) {
        changed = true;
        return w.replace(end, rep);
      }
    return w;
  });
  return changed ? out.join(' ') : null;
}
const derived = elstat
  .map((e) => ({ ...e, dem: demotic(e.name, e.latin) }))
  .filter((e) => e.dem !== null);
emit(
  'elstat-oikismoi-dimotiki',
  [
    ELSTAT_HEAD,
    `DERIVED everyday variants of official names (ending chosen by ELSTAT's Latin-character column, see scripts/build-lists.mjs); accents not adjusted; retrieved ${RETRIEVED}`,
  ],
  derived.map((e) => e.dem),
  { keepComma: true },
  'derived, needs native check',
);
writeFileSync(
  join(root, 'lists', '_intermediate', 'elstat-dimotiki-pairs.tsv'),
  'official\tlatin\tderived\tpopulation2021\n' +
    derived
      .sort((a, b) => b.pop - a.pop)
      .map((e) => `${e.name}\t${e.latin}\t${e.dem}\t${e.pop}`)
      .join('\n') +
    '\n',
);

// ---------------------------------------------------------------- EU Vocabularies
const EU_HEAD = 'EU Vocabularies (Publications Office of the EU), authority table';
const euC = tsv('lists/_intermediate/eu-countries.tsv').map(
  ([code, status, schemes, el, en, alt]) => ({
    code,
    status,
    schemes: schemes.split(','),
    el,
    en,
    alt,
  }),
);
const star = (s) => s.replace(/\*+$/, '');
emit(
  'eu-chores',
  [
    `${EU_HEAD} "Countries and territories" v20261209-0, Greek prefLabel; CC BY 4.0`,
    'current UN members (scheme 0009) and countries/territories issuing citizenship (scheme 0001)',
  ],
  euC
    .filter(
      (c) => c.status === 'current' && (c.schemes.includes('0009') || c.schemes.includes('0001')),
    )
    .map((c) => star(c.el)),
  { keepComma: true, maxWords: 6 },
);
emit(
  'eu-chores-kai-edafi',
  [
    `${EU_HEAD} "Countries and territories" v20261209-0, Greek prefLabel; CC BY 4.0`,
    'every current concept except marine areas (scheme 0002): countries, territories, overseas regions',
  ],
  euC
    .filter(
      (c) => c.status === 'current' && !c.schemes.includes('0002') && c.schemes.join('') !== '',
    )
    .map((c) => star(c.el)),
  { keepComma: true, maxWords: 6 },
);
const euP = tsv('lists/_intermediate/eu-places.tsv').map(([code, status, el, en]) => ({
  code,
  status,
  el,
  en,
}));
emit(
  'eu-poleis',
  [
    `${EU_HEAD} "Place" v20261209-0, Greek prefLabel; CC BY 4.0`,
    'localities of the world that have a Greek name in the table (capitals, large cities, EU towns)',
  ],
  euP.filter((p) => p.status === 'current').map((p) => p.el),
);
emit(
  'eu-poleis-ellada',
  [`${EU_HEAD} "Place" v20261209-0, Greek prefLabel; CC BY 4.0`, 'places with code GRC_* or CYP_*'],
  euP.filter((p) => p.status === 'current' && /^(GRC|CYP)_/.test(p.code)).map((p) => p.el),
);

// ---------------------------------------------------------------- Eurostat NUTS (regions, regional units)
const nuts = tsv('lists/_intermediate/nuts-el.tsv').map(([code, level, label]) => ({
  code,
  level: Number(level),
  label,
}));
const NUTS_HEAD =
  'Eurostat, NUTS 2024 classification (NUTS2021-NUTS2024.xlsx, sheet NUTS2024), Greek labels; © European Union, CC BY 4.0';
const splitNuts = (l) => l.split(/,| – /).map((x) => x.replace(/^Ηρωική Νήσος /, '').trim());
emit(
  'nuts-perifereies',
  [
    NUTS_HEAD,
    'NUTS 1 and NUTS 2 labels (the 13 regions, nominative), split at commas; Latin look-alike letters repaired',
  ],
  nuts.filter((n) => n.level <= 2).flatMap((n) => splitNuts(n.label)),
  { keepComma: true, repairLookalikes: true },
);
emit(
  'nuts-nomoi',
  [
    NUTS_HEAD,
    'NUTS 3 labels (regional units / former prefectures, nominative), split at commas and dashes',
  ],
  nuts.filter((n) => n.level === 3).flatMap((n) => splitNuts(n.label)),
  { keepComma: true, repairLookalikes: true },
);

// ---------------------------------------------------------------- IOC World Bird List (Greek column)
if (existsSync(join(root, 'lists', '_intermediate', 'ioc-greek.tsv'))) {
  const ioc = tsv('lists/_intermediate/ioc-greek.tsv').map(([_sci, _fam, greek]) => greek);
  // "(Κοινός) Πετροσπουργίτης" -> both "Κοινός Πετροσπουργίτης" and "Πετροσπουργίτης"
  const expand = (g) =>
    /\(/.test(g)
      ? [
          g.replace(/[()]/g, '').replace(/\s+/g, ' ').trim(),
          g
            .replace(/\([^)]*\)/g, '')
            .replace(/\s+/g, ' ')
            .trim(),
        ]
      : [g];
  emit(
    'ioc-poulia',
    [
      'IOC World Bird List v15.2, multilingual version, Greek column (Gill, Donsker & Rasmussen, eds); CC BY 3.0; https://www.worldbirdnames.org',
      `Greek species names (birds recorded in Greece); optional words in parentheses expanded to both forms; retrieved ${RETRIEVED}`,
    ],
    ioc.flatMap(expand),
    { keepComma: true, repairLookalikes: true },
  );
}

// ---------------------------------------------------------------- ESCO occupations
const escoDir = join(root, 'raw', 'esco');
const escoFiles = existsSync(escoDir)
  ? readdirSync(escoDir)
      .filter((f) => f.endsWith('.json.gz'))
      .sort()
  : [];
if (escoFiles.length > 0) {
  const occ = new Map();
  for (const f of escoFiles) {
    const j = JSON.parse(gunzipSync(readFileSync(join(escoDir, f))).toString('utf8'));
    for (const r of j._embedded.results)
      occ.set(r.uri, { pref: r.preferredLabel?.el ?? '', alt: r.alternativeLabel?.el ?? [] });
  }
  const pref = [...occ.values()].map((o) => o.pref);
  const all = [...occ.values()]
    .flatMap((o) => [o.pref, ...o.alt])
    .flatMap((l) => l.split('/'))
    .map((s) => s.trim());
  const ESCO_HEAD = `ESCO v1.2 occupations, Greek labels (ec.europa.eu/esco/api/search?language=el&type=occupation&full=true), © European Union, CC BY 4.0; ${occ.size} occupations; retrieved ${RETRIEVED}`;
  const rule = { keepComma: true, extraDrop: /,/ };
  emit(
    'esco-epaggelmata',
    [
      ESCO_HEAD,
      'preferred and alternative labels, split on "/", at most 3 words and 40 characters, no commas, parentheses or digits (BJ-420 rule)',
    ],
    all.filter((l) => [...l].length <= 40),
    { ...rule, maxWords: 3 },
  );
  emit(
    'esco-epaggelmata-4',
    [ESCO_HEAD, 'same, at most 4 words (BJ-414 rule)'],
    all.filter((l) => [...l].length <= 40),
    { ...rule, maxWords: 4 },
  );
  emit(
    'esco-epaggelmata-1',
    [ESCO_HEAD, 'same, one-word titles only (what players write)'],
    all.filter((l) => [...l].length <= 40),
    { ...rule, maxWords: 1 },
  );
  stats['esco-epaggelmata'].note =
    `occupations ${occ.size}; preferred labels not in Greek script: ${pref.filter((p) => !/\p{Script=Greek}/u.test(p)).length}; label forms before filters: ${all.length}`;
}

// ---------------------------------------------------------------- Wikidata
const WD = 'Wikidata (CC0)';
function wd(
  name,
  list,
  about,
  { min = 0, opts = {}, map = (r) => r.label, filter = () => true } = {},
) {
  const rows = readBindings(root, name);
  if (rows === null) {
    stats[list] = {
      source: `${WD} ${name}`,
      note: 'QUERY NOT FETCHED',
      steps: { input: 0, output: 0 },
      perLetter: {},
      samples: [],
    };
    return [];
  }
  const kept = rows.filter((r) => Number(r.s ?? 0) >= min && filter(r));
  const out = emit(
    list,
    [
      `${WD}: ${about}; query scripts/queries/${name}.rq; retrieved ${RETRIEVED}`,
      `threshold: at least ${min} sitelinks (${rows.length} rows fetched, ${kept.length} at threshold)`,
    ],
    kept.map(map).filter(Boolean),
    opts,
  );
  stats[list].fetched = rows.length;
  return out;
}
const ADMIN =
  /^(Δημοτική|Τοπική) (Κοινότητα|Ενότητα)|^(Δήμος|Κοινότητα|Παραδοσιακός οικισμός|Οικισμός|Νομός|Επαρχία|Περιφέρεια|Περιφερειακή)\s|επισκοπή|Πατριαρχείο|Μητρόπολη|Μονή\s|Αποκεντρωμένη/iu;
// Wikidata disambiguates Greek villages with a trailing genitive and no brackets ("Γαλαξίδι Φωκίδας",
// "Ασπροχόρτι Σάμου"). When the label is not itself an ELSTAT settlement name but the label without its
// last word is (official or derived everyday form), the last word is dropped.
const elstatNames = new Set([...elstat.map((e) => e.name), ...derived.map((e) => e.dem)].map(fold));
let genitiveStripped = 0;
const shortName = (r) => {
  const w = r.label
    .normalize('NFC')
    .split('/')[0]
    .replace(/\s*\(.*$/, '')
    .replace(/,.*$/, '')
    .trim()
    .split(/\s+/); // 'Πλατάνι/Τσιναρλί' (Cyprus, Greek/Turkish name) keeps the Greek name
  if (
    w.length >= 2 &&
    !elstatNames.has(fold(w.join(' '))) &&
    elstatNames.has(fold(w.slice(0, -1).join(' ')))
  ) {
    genitiveStripped++;
    return w.slice(0, -1).join(' ');
  }
  return w.join(' ');
};
const withGenitive = (list) => {
  stats[list].genitiveSuffixStripped = genitiveStripped;
  genitiveStripped = 0;
};
wd(
  'wd-oikismoi-gr',
  'wd-oikismoi-gr',
  'settlements, communes, municipal units and municipalities of Greece (el labels); trailing disambiguating genitive dropped when the short form is an ELSTAT name',
  { map: shortName, opts: { extraDrop: ADMIN } },
);
withGenitive('wd-oikismoi-gr');
wd(
  'wd-poleis-gr',
  'wd-poleis-gr',
  'places in Greece or Cyprus that have a population statement and at least 10 sitelinks (el labels): the well-known towns, islands and municipalities',
  { min: 10, map: shortName, opts: { extraDrop: ADMIN } },
);
withGenitive('wd-poleis-gr');
wd(
  'wd-oikismoi-cy',
  'wd-oikismoi-cy',
  'communities, villages and municipalities of Cyprus (el labels; of a Greek/Turkish pair the Greek name)',
  { map: (r) => r.label.split('/')[0].trim(), opts: { extraDrop: ADMIN } },
);
wd(
  'wd-perifereies-gr',
  'wd-perifereies',
  'administrative regions, regional units and former prefectures of Greece (el labels)',
  {
    filter: (r) => /^(Περιφέρεια|Περιφερειακή|Νομός)/.test(r.label),
    opts: {
      maxWords: 7,
      strip: (t) => t.replace(/^(Περιφέρεια|Περιφερειακή [Εε]νότητα|Νομός)\s+/u, ''),
    },
  },
);
wd('wd-nisia-gr', 'wd-nisia', 'islands and islets of Greece and Cyprus (el labels)', { min: 5 });
wd(
  'wd-vouna-gr',
  'wd-vouna',
  'mountains, mountain ranges and ridges of Greece and Cyprus (el labels)',
  { min: 2 },
);
wd('wd-nera-gr', 'wd-nera-ellada', 'rivers, lakes and reservoirs of Greece and Cyprus (el labels)');
wd(
  'wd-limnes-thalasses-kosmos',
  'wd-limnes-thalasses-kosmos',
  'lakes, seas, bays, straits and oceans of the world (el labels)',
  { min: 30 },
);
wd('wd-potamoi-kosmos-30', 'wd-potamoi-kosmos', 'rivers of the world (el labels)', { min: 30 });
wd('wd-poleis-kosmos', 'wd-poleis-kosmos', 'cities (Q515) of the world (el labels)', { min: 40 });
wd(
  'wd-megales-poleis-kosmos',
  'wd-megales-poleis-kosmos',
  'big cities, million cities and towns of the world (el labels)',
  { min: 40 },
);
wd('wd-chores', 'wd-chores', 'sovereign states and countries (el labels)', {
  min: 100,
  opts: { maxWords: 6 },
});
wd('wd-protevouses', 'wd-protevouses', 'capitals (P36) of current sovereign states (el labels)');
wd('wd-ratses-skylon', 'wd-ratses-skylon', 'dog breeds (el labels)', { min: 3 });
wd('wd-athlimata', 'wd-athlimata', 'sports and types of sport (el labels)', { min: 10 });
wd('wd-chromata', 'wd-chromata', 'colours and shades (el labels)', { min: 8 });
wd('wd-stoicheia', 'wd-stoicheia', 'chemical elements (el labels)');
wd('wd-glosses', 'wd-glosses', 'languages (el labels)', { min: 40 });
wd('wd-nomismata', 'wd-nomismata', 'currencies (el labels)', { min: 30 });
wd('wd-theoi', 'wd-theoi', 'Greek deities and mythological figures (el labels)', { min: 15 });
// taxa: elwiki titles that are not the scientific name
const LATINISH = (r) => r.label && r.sci && fold(r.label) !== fold(r.sci);
for (const [q, list, about] of [
  ['wd-poulia', 'wd-poulia', 'birds'],
  ['wd-psaria', 'wd-psaria', 'fish'],
  ['wd-entoma', 'wd-entoma', 'insects'],
  ['wd-zoa', 'wd-zoa', 'mammals, reptiles, amphibians, arachnids, molluscs, crustaceans'],
  ['wd-fyta', 'wd-fyta', 'plants'],
  ['wd-manitaria', 'wd-manitaria', 'fungi'],
]) {
  if (existsSync(join(root, 'raw', 'wikidata', `${q}.json`)))
    wd(
      q,
      list,
      `${about}: Greek Wikipedia titles of species and genera that differ from the scientific name`,
      { filter: LATINISH },
    );
}
// Fallback used on 2026-12-11: the same grouping done offline from the flat list of taxa with a
// Greek Wikipedia article and their parent chain (scripts/taxa-fetch.mjs).
const flatFile = join(root, 'raw', 'wikidata', 'wd-taxa-elwiki-flat.json'),
  parFile = join(root, 'raw', 'wikidata', 'wd-taxa-parents.json');
if (existsSync(flatFile) && existsSync(parFile)) {
  const flat = readBindings(root, 'wd-taxa-elwiki-flat');
  const parents = JSON.parse(readFileSync(parFile, 'utf8'));
  const q = (u) => u.split('/').pop();
  const memo = new Map();
  const ancestors = (x) => {
    if (memo.has(x)) return memo.get(x);
    const seen = new Set();
    const stack = [x];
    while (stack.length) {
      const c = stack.pop();
      for (const p of parents[c] ?? [])
        if (!seen.has(p)) {
          seen.add(p);
          stack.push(p);
        }
    }
    memo.set(x, seen);
    return seen;
  };
  const GROUPS = {
    'wd-poulia': [['Q5113'], 'birds'],
    'wd-psaria': [
      ['Q127282', 'Q25371', 'Q500266'],
      'ray-finned fish, cartilaginous fish, cyclostomes',
    ],
    'wd-entoma': [['Q1390'], 'insects'],
    'wd-zoa': [
      ['Q7377', 'Q10811', 'Q10908', 'Q1358', 'Q25326', 'Q25364'],
      'mammals, reptiles, amphibians, arachnids, molluscs, crustaceans',
    ],
    'wd-thilastika': [['Q7377'], 'mammals'],
    'wd-fyta': [['Q756'], 'plants'],
    'wd-manitaria': [['Q764'], 'fungi'],
    'wd-zoa-ola': [['Q729'], 'all animals'],
  };
  const RANKS = new Set(['Q7432', 'Q34740']);
  const byItem = new Map();
  for (const r of flat) {
    const k = q(r.i);
    const e = byItem.get(k) ?? { ...r, ranks: new Set() };
    if (r.rank) e.ranks.add(q(r.rank));
    byItem.set(k, e);
  }
  for (const [list, [groups, about]] of Object.entries(GROUPS)) {
    for (const anyRank of [false, true]) {
      const rows = [...byItem.entries()].filter(
        ([k, r]) =>
          (anyRank || [...r.ranks].some((x) => RANKS.has(x))) &&
          (groups.includes(k) || groups.some((g) => ancestors(k).has(g))),
      );
      const sameAsLatin = rows.filter(
        ([, r]) => fold(r.label.replace(/\s*\(.*$/, '')) === fold(r.sci),
      ).length;
      const name = anyRank ? `${list}-kathe-vathmida` : list;
      if (anyRank && !['wd-zoa-ola', 'wd-fyta', 'wd-poulia', 'wd-psaria'].includes(list)) continue;
      emit(
        name,
        [
          `${WD}: ${about}: Greek Wikipedia titles of ${anyRank ? 'taxa of any rank' : 'species and genera'} that differ from the scientific name; queries scripts/queries/wd-taxa-elwiki-flat.rq + parent walk (scripts/taxa-fetch.mjs), equivalent to scripts/queries/${list}.rq on QLever; retrieved ${RETRIEVED}`,
          `${rows.length} taxa in the group, ${sameAsLatin} with a title equal to the scientific name`,
        ],
        rows.map(([, r]) => r.label),
        {},
      );
    }
  }
}
if (existsSync(join(root, 'raw', 'wikidata', 'wd-taxa-common-flat.json')))
  wd(
    'wd-taxa-common-flat',
    'wd-taxa-koina-onomata',
    'Greek taxon common names (P1843) of any taxon',
    {},
  );
// everyday classes
for (const [q, min, about] of [
  ['wd-frouta', 10, 'fruit'],
  ['wd-lachanika', 10, 'vegetables'],
  ['wd-bacharika', 10, 'spices and herbs'],
  ['wd-mousika-organa', 15, 'musical instruments'],
  ['wd-ochimata', 10, 'vehicles (direct subclasses)'],
  ['wd-roucha', 15, 'clothing'],
  ['wd-pota', 20, 'drinks'],
  ['wd-fagita', 20, 'dishes and food'],
  ['wd-ellinika-fagita', 1, 'food of Greek or Cypriot origin / Greek cuisine'],
  ['wd-meli-somatos', 30, 'body parts and organs'],
  ['wd-dentra', 10, 'trees'],
  ['wd-louloudia', 10, 'flowers and flowering plants'],
]) {
  wd(q, q, `${about} (el labels; everyday class, judged noisy in BJ-422)`, { min });
}

// ---------------------------------------------------------------- first names and surnames
function nameCounts(name, list, minBearers, about) {
  const rows = readBindings(root, name);
  if (rows === null) return;
  const withEl = rows.filter((r) => r.label);
  // several name items can carry the same Greek label (variants, male/female items): add them up
  const sum = new Map();
  for (const r of withEl) {
    const k = r.label.normalize('NFC').trim();
    sum.set(k, (sum.get(k) ?? 0) + Number(r.n));
  }
  const kept = [...sum].filter(([, n]) => n >= minBearers);
  const out = emit(
    list,
    [
      `${WD}: ${about}; query scripts/queries/${name}.rq; retrieved ${RETRIEVED}`,
      `threshold: at least ${minBearers} bearers (summed over name items with the same Greek label); ${rows.length} name items, ${rows.length - withEl.length} without a Greek label (dropped, ${rows.filter((r) => !r.label).reduce((a, r) => a + Number(r.n), 0)} bearers), ${sum.size} distinct Greek labels`,
    ],
    kept.map(([l]) => l),
  );
  const ok = new Set(out);
  writeFileSync(
    join(root, 'lists', `${list}.counts.tsv`),
    `# ${about}; query scripts/queries/${name}.rq (pipeline/src/names.ts format)\nname\tbearers\n` +
      kept
        .filter(([l]) => ok.has(l))
        .sort((a, b) => b[1] - a[1])
        .map(([l, n]) => `${l}\t${n}`)
        .join('\n') +
      '\n',
  );
}
nameCounts(
  'wd-onomata-1975',
  'wd-onomata-1975',
  2,
  'given names (P735) of citizens of Greece or Cyprus born 1975 or later',
);
nameCounts(
  'wd-onomata-all',
  'wd-onomata',
  3,
  'given names (P735) of citizens of Greece or Cyprus, any birth year',
);
nameCounts(
  'wd-eponyma-all',
  'wd-eponyma-p734',
  2,
  'family names (P734) of citizens of Greece or Cyprus',
);
const people = readBindings(root, 'wd-anthropoi');
if (people !== null) {
  const byPerson = new Map();
  for (const r of people) if (!byPerson.has(r.p)) byPerson.set(r.p, r);
  const first = new Map(),
    last = new Map(),
    firstWithP735 = new Map();
  for (const r of byPerson.values()) {
    const t = r.label
      .normalize('NFC')
      .replace(/\s*\(.*$/, '')
      .replace(/,.*$/, '')
      .trim()
      .split(/\s+/);
    if (
      t.length < 2 ||
      t.length > 3 ||
      !t.every(
        (w) =>
          /^\p{Script=Greek}[\p{Script=Greek}\p{M}'’-]*$/u.test(w) &&
          w[0] === w[0].toLocaleUpperCase('el-GR') &&
          w.length > 1,
      )
    )
      continue;
    first.set(t[0], (first.get(t[0]) ?? 0) + 1);
    if (r.name) firstWithP735.set(t[0], (firstWithP735.get(t[0]) ?? 0) + 1);
    last.set(t[t.length - 1], (last.get(t[t.length - 1]) ?? 0) + 1);
  }
  const head = (what, min) => [
    `${WD}: ${what} of the Greek labels of people who are citizens of Greece or Cyprus (2-3 word labels in Greek script); query scripts/queries/wd-anthropoi.rq; retrieved ${RETRIEVED}`,
    `threshold: at least ${min} people; ${byPerson.size} people with a Greek label`,
  ];
  // a first token counts as a given name when at least 2 of its bearers carry a given-name statement
  const f = [...first].filter(([w, n]) => n >= 5 && (firstWithP735.get(w) ?? 0) >= 2);
  emit(
    'wd-onomata-proto-token',
    head('first word', 5),
    f.map(([w]) => w),
    {},
    'first token of person labels; given-name statement on at least 2 bearers',
  );
  writeFileSync(
    join(root, 'lists', 'wd-onomata-proto-token.counts.tsv'),
    'name\tpeople\twith_P735\n' +
      f
        .sort((a, b) => b[1] - a[1])
        .map(([w, n]) => `${w}\t${n}\t${firstWithP735.get(w)}`)
        .join('\n') +
      '\n',
  );
  const l = [...last].filter(([, n]) => n >= 3);
  emit(
    'wd-eponyma-teleftaio-token',
    head('last word', 3),
    l.map(([w]) => w),
    {},
    'last token of person labels',
  );
  writeFileSync(
    join(root, 'lists', 'wd-eponyma-teleftaio-token.counts.tsv'),
    'surname\tpeople\n' +
      l
        .sort((a, b) => b[1] - a[1])
        .map(([w, n]) => `${w}\t${n}`)
        .join('\n') +
      '\n',
  );
}

// ---------------------------------------------------------------- el.wiktionary topic categories
const wdir = join(root, 'raw', 'wiktionary');
if (existsSync(wdir))
  for (const f of readdirSync(wdir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    const slug = f.slice(0, -5);
    const data = JSON.parse(readFileSync(join(wdir, f), 'utf8'));
    const titles = data.flatMap((d) =>
      (d.response.query?.categorymembers ?? [])
        .filter((m) => m.type === 'page' && m.ns === 0)
        .map((m) => m.title),
    );
    const cats = [...new Set(data.map((d) => d.category))];
    emit(
      `wikt-${slug}`,
      [
        `el.wiktionary.org category members (CC BY-SA 4.0): ${cats[0]} and ${cats.length - 1} sub-categories (depth <= 2); retrieved ${RETRIEVED}`,
        'page titles in the main namespace; lemma forms as written by Wiktionary (lower case for common nouns)',
      ],
      titles,
      { keepComma: true, dropPolytonic: true },
    );
  }

// ---------------------------------------------------------------- derived everyday forms confirmed by Wikidata
{
  const rd = (n) =>
    readFileSync(join(root, 'lists', `${n}.txt`), 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'));
  const wdNames = new Set([...rd('wd-oikismoi-gr'), ...rd('wd-poleis-gr')].map(fold));
  const all = rd('elstat-oikismoi-dimotiki');
  const ok = all.filter((x) => wdNames.has(fold(x)));
  emit(
    'elstat-oikismoi-dimotiki-epivevaiomena',
    [
      ELSTAT_HEAD + '; cross-checked with Wikidata (CC0)',
      `derived everyday variants that also occur as a Wikidata Greek label of a place in Greece (${ok.length} of ${all.length}); retrieved ${RETRIEVED}`,
    ],
    ok,
    { keepComma: true },
    'derived and confirmed',
  );
  const off = rd('elstat-oikismoi');
  stats['elstat-oikismoi'].note =
    `official names also found among Wikidata Greek labels: ${off.filter((x) => wdNames.has(fold(x))).length} of ${off.length}`;
}

// ---------------------------------------------------------------- pool evidence
// Union (by folded form) of the lists that would feed the four main dictionaries.
const read = (n) =>
  existsSync(join(root, 'lists', `${n}.txt`))
    ? readFileSync(join(root, 'lists', `${n}.txt`), 'utf8')
        .split('\n')
        .filter((l) => l && !l.startsWith('#'))
    : [];
const EVIDENCE = {
  'poli (city)': [
    'elstat-oikismoi-pop200',
    'elstat-oikismoi-dimotiki-epivevaiomena',
    'wd-poleis-gr',
    'eu-poleis',
    'wd-megales-poleis-kosmos',
    'wd-poleis-kosmos',
    'wd-protevouses',
  ],
  'poli, well-known only': ['wd-poleis-gr', 'eu-poleis', 'wd-protevouses'],
  'chora (country)': ['eu-chores'],
  'onoma (first name)': ['wd-onomata', 'wd-onomata-proto-token'],
  'zoo (animal)': [
    'ioc-poulia',
    'wd-zoa-ola-kathe-vathmida',
    'wd-ratses-skylon',
    'wikt-zoa',
    'wikt-ptina',
    'wikt-psaria',
    'wikt-entoma',
    'wikt-thilastika',
  ],
  'fyto (plant)': [
    'wd-fyta-kathe-vathmida',
    'wikt-fyta',
    'wikt-dentra',
    'wikt-louloudia',
    'wikt-frouta',
    'wikt-lachanika',
  ],
  'epaggelma (job), one word': ['esco-epaggelmata-1'],
  'epaggelma (job), up to 3 words': ['esco-epaggelmata'],
};
const ev = [
  '| dictionary (lists) | total | ' + ALPHABET.join(' | ') + ' |',
  '|---|---|' + ALPHABET.map(() => '---').join('|') + '|',
];
const evidence = {};
for (const [k, lists] of Object.entries(EVIDENCE)) {
  const set = new Set(lists.flatMap(read).map(fold));
  const per = perLetter([...set]);
  evidence[k] = { lists, total: set.size, perLetter: per };
  ev.push(`| ${k} | ${set.size} | ${ALPHABET.map((l) => per[l]).join(' | ')} |`);
}
writeFileSync(
  join(root, 'lists', '_pool-evidence.md'),
  ev.join('\n') +
    '\n\n' +
    Object.entries(EVIDENCE)
      .map(([k, l]) => `- ${k}: ${l.join(', ')}`)
      .join('\n') +
    '\n',
);
writeFileSync(join(root, 'lists', '_pool-evidence.json'), JSON.stringify(evidence, null, 1));

// ---------------------------------------------------------------- write statistics
writeFileSync(join(root, 'lists', '_stats.json'), JSON.stringify(stats, null, 1));
const md = [
  '| list | in | out | dropped: latin / mixed / digits / brackets / >words / rule / dup | folded-distinct | weakest pool letters |',
  '|---|---|---|---|---|---|',
];
for (const [name, s] of Object.entries(stats)) {
  const st = s.steps;
  if (!st.output) {
    md.push(`| ${name} | ${st.input} | 0 | ${s.note} | | |`);
    continue;
  }
  const weak = ALPHABET.map((l) => [l, s.perLetter[l]])
    .sort((a, b) => a[1] - b[1])
    .slice(0, 6)
    .map(([l, n]) => `${l}:${n}`)
    .join(' ');
  md.push(
    `| ${name} | ${st.input} | ${st.output} | ${st.latinScript} / ${st.mixedScript}${st.lookalikesRepaired ? ' (repaired ' + st.lookalikesRepaired + ')' : ''}${st.polytonicDropped ? ' (polytonic dropped ' + st.polytonicDropped + ')' : ''} / ${st.digits} / ${st.brackets} / ${st.tooManyWords} / ${st.extraRule} / ${st.duplicates} | ${st.distinctFolded} | ${weak} |`,
  );
}
md.push(
  '',
  '## Per-letter counts',
  '',
  `| list | ${ALPHABET.join(' | ')} |`,
  `|---|${ALPHABET.map(() => '---').join('|')}|`,
);
for (const [name, s] of Object.entries(stats))
  if (s.steps.output) md.push(`| ${name} | ${ALPHABET.map((l) => s.perLetter[l]).join(' | ')} |`);
md.push('', '## 15 random samples per list (seed 20261211)', '');
for (const [name, s] of Object.entries(stats))
  if (s.steps.output) md.push(`- **${name}**: ${s.samples.join(' · ')}`);
writeFileSync(join(root, 'lists', '_stats.md'), md.join('\n') + '\n');
console.log(
  Object.entries(stats)
    .map(
      ([n, s]) => `${n}: ${s.steps.input} -> ${s.steps.output}${s.note ? ' (' + s.note + ')' : ''}`,
    )
    .join('\n'),
);
