import type { LanguageInput } from './languages';
import { normalize } from './normalize';

/** Both normalised forms need at least this many code points for typo tolerance (PRD §6.5). */
export const TYPO_TOLERANCE_MIN_LENGTH = 6;
/** Maximum OSA distance that still counts as the same answer. */
export const TYPO_TOLERANCE_MAX_DISTANCE = 1;

/**
 * Optimal string alignment distance (restricted Damerau-Levenshtein): insertions, deletions,
 * substitutions and transpositions of adjacent characters, no substring edited twice. Counts
 * Unicode code points.
 */
export function osaDistance(a: string, b: string): number {
  const s = [...a];
  const t = [...b];
  const cols = t.length + 1;
  // Flat (rows × cols) matrix; d[i][j] = distance between s[0..i) and t[0..j).
  const d = new Array<number>((s.length + 1) * cols).fill(0);
  const at = (i: number, j: number): number => d[i * cols + j] as number;
  for (let i = 0; i <= s.length; i++) d[i * cols] = i;
  for (let j = 0; j <= t.length; j++) d[j] = j;
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        best = Math.min(best, at(i - 2, j - 2) + 1);
      }
      d[i * cols + j] = best;
    }
  }
  return at(s.length, t.length);
}

/** Same-answer test on already normalised forms. */
function sameNormalized(a: string, b: string): boolean {
  if (a.length === 0 || b.length === 0) return false;
  if (a === b) return true;
  const shorter = Math.min([...a].length, [...b].length);
  return shorter >= TYPO_TOLERANCE_MIN_LENGTH && osaDistance(a, b) <= TYPO_TOLERANCE_MAX_DISTANCE;
}

/**
 * Two answers in the same category are the same when their normalised forms are equal, or when
 * both have ≥ 6 code points and an OSA distance ≤ 1 (PRD §6.5 rule 5). Empty answers never match.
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
