import type { DictionaryType } from '@bokstavsjakt/content';
import type { BundleLang } from './bundle';

type Inputs = Readonly<Partial<Record<DictionaryType, readonly string[]>>>;

/**
 * Which seed lists (`seed/sv/<name>.txt`) make up each Swedish dictionary bundle. Broad types are
 * unions of narrower ones, so "Stad" accepts Swedish towns and capitals, "Djur" accepts birds.
 */
const SV_INPUTS: Inputs = {
  stad: ['stad', 'svensk-ort', 'kommun', 'huvudstad', 'wd-tatort', 'wd-smaort', 'wd-stad-varld'],
  'svensk-ort': ['svensk-ort', 'kommun', 'wd-tatort', 'wd-smaort'],
  land: ['land'],
  huvudstad: ['huvudstad'],
  vatten: ['vatten', 'wd-vatten-se', 'wd-vatten-varld'],
  landskap: ['landskap'],
  lan: ['lan'],
  kommun: ['kommun'],
  djur: ['djur', 'fagel', 'fisk', 'insekt', 'hundras', 'dyntaxa-djur', 'wd-hundras'],
  hundras: ['hundras', 'wd-hundras'],
  fagel: ['fagel', 'dyntaxa-fagel'],
  fisk: ['fisk', 'dyntaxa-fisk'],
  insekt: ['insekt', 'dyntaxa-insekt'],
  vaxt: ['vaxt', 'trad', 'blomma', 'frukt', 'gronsak', 'bar', 'krydda', 'dyntaxa-vaxt'],
  trad: ['trad'],
  blomma: ['blomma'],
  svamp: ['svamp', 'dyntaxa-svamp'],
  frukt: ['frukt'],
  gronsak: ['gronsak'],
  bar: ['bar'],
  krydda: ['krydda'],
  matratt: ['matratt'],
  bakverk: ['bakverk'],
  dryck: ['dryck'],
  fornamn: ['fornamn', 'fornamn-scb', 'fornamn-wikidata'],
  yrke: ['yrke', 'esco-yrke'],
  sport: ['sport', 'wd-sport'],
  klader: ['klader'],
  farg: ['farg', 'wd-farg'],
  instrument: ['instrument'],
  fordon: ['fordon'],
  kroppsdel: ['kroppsdel'],
  sprak: ['sprak'],
  grundamne: ['grundamne'],
  'svensk-artist': ['svensk-artist'],
  'svenskt-lag': ['svenskt-lag'],
  religion: ['religion'],
  'svensk-monark': ['svensk-monark'],
  valuta: ['valuta'],
  'varldsdel-hav': ['varldsdel-hav'],
  'engelskt-djur': ['engelskt-djur'],
  'engelsk-farg': ['engelsk-farg'],
  'engelsk-mat': ['engelsk-mat'],
  'engelsk-kroppsdel': ['engelsk-kroppsdel'],
  'engelskt-yrke': ['engelskt-yrke'],
  'engelskt-kladesplagg': ['engelskt-kladesplagg'],
};

/**
 * Romanian bundles (BJ-355) from `seed/ro/<name>.txt`. They reuse the Swedish type ids where the
 * meaning is the same (`stad` = oraș, `djur` = animal) and add `rumansk-ort` and `judet`.
 */
const RO_INPUTS: Inputs = {
  stad: [
    'oras-lume',
    'rumansk-ort',
    'capitala',
    'wd-localitati',
    'wd-orase-lume',
    'wd-orase-mari-lume',
  ],
  'rumansk-ort': ['rumansk-ort', 'wd-localitati'],
  judet: ['judet'],
  land: ['tara'],
  huvudstad: ['capitala'],
  vatten: ['rau-lac', 'wd-ape-ro', 'wd-ape-lume', 'wd-rauri-lume'],
  djur: [
    'animal',
    'pasare',
    'peste',
    'insecta',
    'wd-rase-caini',
    'wd-animale',
    'wd-pasari',
    'wd-pesti',
    'wd-insecte',
  ],
  fagel: ['pasare', 'wd-pasari'],
  fisk: ['peste', 'wd-pesti'],
  insekt: ['insecta', 'wd-insecte'],
  vaxt: ['planta', 'copac', 'floare', 'fruct', 'leguma', 'condiment', 'wd-plante'],
  trad: ['copac'],
  blomma: ['floare'],
  svamp: ['ciuperca', 'wd-ciuperci'],
  frukt: ['fruct'],
  gronsak: ['leguma'],
  krydda: ['condiment'],
  dryck: ['bautura'],
  fornamn: ['prenume', 'prenume-wikidata'],
  yrke: ['meserie', 'esco-meserie'],
  sport: ['sport', 'wd-sport'],
  klader: ['haina'],
  farg: ['culoare', 'wd-culori'],
  instrument: ['instrument'],
  fordon: ['vehicul'],
  kroppsdel: ['parte-corp'],
};

/** Dictionary → seed lists, per language. */
export const DICT_INPUTS: Readonly<Record<BundleLang, Inputs>> = { sv: SV_INPUTS, ro: RO_INPUTS };
