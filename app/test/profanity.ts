import vectors from '../../packages/content/test-vectors/profanity.json';

/** A blocked word from the content test vectors, so no obscenity is spelled out in app tests. */
export const PROFANE = (vectors.cases as { input: string; profane: boolean }[]).find(
  (c) => c.profane,
)?.input as string;
