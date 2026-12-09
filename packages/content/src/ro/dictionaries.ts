// Romanian dictionaries (built by pipeline/, BJ-355). Static imports so Metro ships them in the
// app bundle (CNT-2); the type ids are shared with Swedish where the meaning is the same.
import stad from '../../dictionaries/ro/stad.json';
import rumanskOrt from '../../dictionaries/ro/rumansk-ort.json';
import judet from '../../dictionaries/ro/judet.json';
import land from '../../dictionaries/ro/land.json';
import huvudstad from '../../dictionaries/ro/huvudstad.json';
import vatten from '../../dictionaries/ro/vatten.json';
import djur from '../../dictionaries/ro/djur.json';
import fagel from '../../dictionaries/ro/fagel.json';
import fisk from '../../dictionaries/ro/fisk.json';
import insekt from '../../dictionaries/ro/insekt.json';
import vaxt from '../../dictionaries/ro/vaxt.json';
import trad from '../../dictionaries/ro/trad.json';
import blomma from '../../dictionaries/ro/blomma.json';
import svamp from '../../dictionaries/ro/svamp.json';
import frukt from '../../dictionaries/ro/frukt.json';
import gronsak from '../../dictionaries/ro/gronsak.json';
import krydda from '../../dictionaries/ro/krydda.json';
import dryck from '../../dictionaries/ro/dryck.json';
import fornamn from '../../dictionaries/ro/fornamn.json';
import yrke from '../../dictionaries/ro/yrke.json';
import sport from '../../dictionaries/ro/sport.json';
import klader from '../../dictionaries/ro/klader.json';
import farg from '../../dictionaries/ro/farg.json';
import instrument from '../../dictionaries/ro/instrument.json';
import fordon from '../../dictionaries/ro/fordon.json';
import kroppsdel from '../../dictionaries/ro/kroppsdel.json';
import type { DictionaryType } from '../types';

/** Raw bundle JSON per Romanian dictionary type (validated by `../dictionaries.ts`). */
export const RO_DICTIONARIES: Readonly<Partial<Record<DictionaryType, unknown>>> = {
  stad,
  'rumansk-ort': rumanskOrt,
  judet,
  land,
  huvudstad,
  vatten,
  djur,
  fagel,
  fisk,
  insekt,
  vaxt,
  trad,
  blomma,
  svamp,
  frukt,
  gronsak,
  krydda,
  dryck,
  fornamn,
  yrke,
  sport,
  klader,
  farg,
  instrument,
  fordon,
  kroppsdel,
};
