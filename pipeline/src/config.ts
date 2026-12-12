import { perCountry, type BundleLang } from './bundle';
import type { DictInputs } from './country';

/**
 * Dictionary → seed lists (`seed/<code>/<list>.txt`), per country: the `inputs` of each country
 * module (`countries/<code>.ts`).
 */
export const DICT_INPUTS: Readonly<Record<BundleLang, DictInputs>> = perCountry((c) => c.inputs);
