import type { LanguageInput } from './languages';
import { normalize } from './normalize';

/** Both normalised forms need at least this many code points for typo tolerance (PRD §6.5). */
export const TYPO_TOLERANCE_MIN_LENGTH = 6;

/** Letters a Swedish keyboard user may type without the ring or dots (owner decision, OQ-89). */
const DOTLESS: ReadonlyMap<string, string> = new Map([
  ['å', 'a'],
  ['ä', 'a'],
  ['ö', 'o'],
]);

/**
 * The typos tolerated between two different answers (BJ-378, CORE-1, OQ-89): exactly one pair of
 * adjacent letters swapped ("Stockhlom"), or exactly one Å/Ä/Ö typed as A/O ("Orebro"). Any other
 * edit is a different answer ("Island" / "Irland", "Lärare" / "Läkare"). Counts code points.
 */
export function isToleratedTypo(a: string, b: string): boolean {
  const s = [...a];
  const t = [...b];
  if (s.length !== t.length) return false;
  const diff: number[] = [];
  for (let i = 0; i < s.length; i++) if (s[i] !== t[i]) diff.push(i);
  const [i, j] = diff;
  if (i === undefined) return false;
  if (j === undefined) {
    const x = s[i] as string;
    const y = t[i] as string;
    return diff.length === 1 && (DOTLESS.get(x) === y || DOTLESS.get(y) === x);
  }
  return diff.length === 2 && j === i + 1 && s[i] === t[j] && s[j] === t[i];
}

/** Same-answer test on already normalised forms. */
function sameNormalized(a: string, b: string): boolean {
  if (a.length === 0 || b.length === 0) return false;
  if (a === b) return true;
  const shorter = Math.min([...a].length, [...b].length);
  return shorter >= TYPO_TOLERANCE_MIN_LENGTH && isToleratedTypo(a, b);
}

/**
 * Two answers in the same category are the same when their normalised forms are equal, or when
 * both have ≥ 6 code points and differ by one tolerated typo (PRD §6.5 rule 5, BJ-378). Empty
 * answers never match.
 */
export function isSameAnswer(a: string, b: string, lang: LanguageInput): boolean {
  return sameNormalized(normalize(a, lang), normalize(b, lang));
}

/** One "×N" group: the normalised key of its first member and the member indices. */
export interface DuplicateGroup {
  key: string;
  members: number[];
}

/**
 * Groups the answers of one category (OQ-26): connected components of `isSameAnswer`, members in
 * ascending input order, groups ordered by their first member, key = normalised first member.
 * Empty answers are left out. Deterministic for a given input order.
 */
export function groupDuplicates(answers: readonly string[], lang: LanguageInput): DuplicateGroup[] {
  const forms = answers.map((a) => normalize(a, lang));
  const parent = forms.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root] as number;
    return root;
  };
  for (let i = 0; i < forms.length; i++) {
    for (let j = i + 1; j < forms.length; j++) {
      if (sameNormalized(forms[i] as string, forms[j] as string)) {
        const ri = find(i);
        const rj = find(j);
        // Keep the smaller index as root so a group's root is its first member.
        if (ri !== rj) parent[Math.max(ri, rj)] = Math.min(ri, rj);
      }
    }
  }
  const groups = new Map<number, DuplicateGroup>();
  forms.forEach((form, i) => {
    if (form.length === 0) return;
    const root = find(i);
    const group = groups.get(root);
    if (group === undefined) groups.set(root, { key: form, members: [i] });
    else group.members.push(i);
  });
  return [...groups.values()];
}
