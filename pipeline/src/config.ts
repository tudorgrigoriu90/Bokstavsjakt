import type { DictionaryType } from '@bokstavsjakt/content';

/**
 * Which seed lists (`seed/<lang>/<name>.txt`) make up each dictionary bundle. Broad types are
 * unions of narrower ones, so "Stad" accepts Swedish towns and capitals, "Djur" accepts birds.
 */
export const DICT_INPUTS: Readonly<Record<DictionaryType, readonly string[]>> = {
  stad: ['stad', 'svensk-ort', 'kommun', 'huvudstad'],
  'svensk-ort': ['svensk-ort', 'kommun'],
  land: ['land'],
  huvudstad: ['huvudstad'],
  vatten: ['vatten'],
  landskap: ['landskap'],
  lan: ['lan'],
  kommun: ['kommun'],
  djur: ['djur', 'fagel', 'fisk', 'insekt', 'hundras'],
  hundras: ['hundras'],
  fagel: ['fagel'],
  fisk: ['fisk'],
  insekt: ['insekt'],
  vaxt: ['vaxt', 'trad', 'blomma', 'frukt', 'gronsak', 'bar', 'krydda'],
  trad: ['trad'],
  blomma: ['blomma'],
  svamp: ['svamp'],
  frukt: ['frukt'],
  gronsak: ['gronsak'],
  bar: ['bar'],
  krydda: ['krydda'],
  matratt: ['matratt'],
  bakverk: ['bakverk'],
  dryck: ['dryck'],
  fornamn: ['fornamn'],
  yrke: ['yrke'],
  sport: ['sport'],
  klader: ['klader'],
  farg: ['farg'],
  instrument: ['instrument'],
  fordon: ['fordon'],
  kroppsdel: ['kroppsdel'],
  sprak: ['sprak'],
  grundamne: ['grundamne'],
  'svensk-artist': ['svensk-artist'],
  'svenskt-lag': ['svenskt-lag'],
};
