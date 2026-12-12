/**
 * "Nästa fält" (BJ-451): the next empty answer after `current`, wrapping round to the top. The
 * current field counts only when it is the last empty one. `null` when every field is filled.
 */
export function nextEmptyIndex(answers: readonly string[], current: number | null): number | null {
  const n = answers.length;
  const from = current ?? -1;
  for (let step = 1; step <= n; step++) {
    const i = (((from + step) % n) + n) % n;
    if ((answers[i] ?? '').trim() === '') return i;
  }
  return null;
}
