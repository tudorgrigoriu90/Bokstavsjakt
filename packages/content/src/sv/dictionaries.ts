// Bundled dictionaries (built by pipeline/, BJ-210). Static imports so Metro ships them in the app
// bundle (CNT-2: no runtime download); lookup sets are built lazily on first use.
import stad from '../../dictionaries/sv/stad.json';
import svenskOrt from '../../dictionaries/sv/svensk-ort.json';
import land from '../../dictionaries/sv/land.json';
import huvudstad from '../../dictionaries/sv/huvudstad.json';
import vatten from '../../dictionaries/sv/vatten.json';
import landskap from '../../dictionaries/sv/landskap.json';
import lan from '../../dictionaries/sv/lan.json';
import kommun from '../../dictionaries/sv/kommun.json';
import djur from '../../dictionaries/sv/djur.json';
import hundras from '../../dictionaries/sv/hundras.json';
import fagel from '../../dictionaries/sv/fagel.json';
import fisk from '../../dictionaries/sv/fisk.json';
import insekt from '../../dictionaries/sv/insekt.json';
import vaxt from '../../dictionaries/sv/vaxt.json';
import trad from '../../dictionaries/sv/trad.json';
import blomma from '../../dictionaries/sv/blomma.json';
import svamp from '../../dictionaries/sv/svamp.json';
import frukt from '../../dictionaries/sv/frukt.json';
import gronsak from '../../dictionaries/sv/gronsak.json';
import bar from '../../dictionaries/sv/bar.json';
import krydda from '../../dictionaries/sv/krydda.json';
import matratt from '../../dictionaries/sv/matratt.json';
import bakverk from '../../dictionaries/sv/bakverk.json';
import dryck from '../../dictionaries/sv/dryck.json';
import fornamn from '../../dictionaries/sv/fornamn.json';
import yrke from '../../dictionaries/sv/yrke.json';
import sport from '../../dictionaries/sv/sport.json';
import klader from '../../dictionaries/sv/klader.json';
import farg from '../../dictionaries/sv/farg.json';
import instrument from '../../dictionaries/sv/instrument.json';
import fordon from '../../dictionaries/sv/fordon.json';
import kroppsdel from '../../dictionaries/sv/kroppsdel.json';
import sprak from '../../dictionaries/sv/sprak.json';
import grundamne from '../../dictionaries/sv/grundamne.json';
import svenskArtist from '../../dictionaries/sv/svensk-artist.json';
import svensktLag from '../../dictionaries/sv/svenskt-lag.json';
import religion from '../../dictionaries/sv/religion.json';
import svenskMonark from '../../dictionaries/sv/svensk-monark.json';
import valuta from '../../dictionaries/sv/valuta.json';
import varldsdelHav from '../../dictionaries/sv/varldsdel-hav.json';
import engelsktDjur from '../../dictionaries/sv/engelskt-djur.json';
import engelskFarg from '../../dictionaries/sv/engelsk-farg.json';
import engelskMat from '../../dictionaries/sv/engelsk-mat.json';
import engelskKroppsdel from '../../dictionaries/sv/engelsk-kroppsdel.json';
import engelsktYrke from '../../dictionaries/sv/engelskt-yrke.json';
import engelsktKladesplagg from '../../dictionaries/sv/engelskt-kladesplagg.json';
import type { DictionaryType } from '../types';

/** Raw bundle JSON per dictionary type (validated by `../dictionaries.ts`). */
export const SV_DICTIONARIES: Readonly<Partial<Record<DictionaryType, unknown>>> = {
  stad,
  'svensk-ort': svenskOrt,
  land,
  huvudstad,
  vatten,
  landskap,
  lan,
  kommun,
  djur,
  hundras,
  fagel,
  fisk,
  insekt,
  vaxt,
  trad,
  blomma,
  svamp,
  frukt,
  gronsak,
  bar,
  krydda,
  matratt,
  bakverk,
  dryck,
  fornamn,
  yrke,
  sport,
  klader,
  farg,
  instrument,
  fordon,
  kroppsdel,
  sprak,
  grundamne,
  'svensk-artist': svenskArtist,
  'svenskt-lag': svensktLag,
  religion,
  'svensk-monark': svenskMonark,
  valuta,
  'varldsdel-hav': varldsdelHav,
  'engelskt-djur': engelsktDjur,
  'engelsk-farg': engelskFarg,
  'engelsk-mat': engelskMat,
  'engelsk-kroppsdel': engelskKroppsdel,
  'engelskt-yrke': engelsktYrke,
  'engelskt-kladesplagg': engelsktKladesplagg,
};
