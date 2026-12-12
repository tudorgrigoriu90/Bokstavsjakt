import type { ContentLabel } from './types';

/** Category themes from PRD §10.2. */
export type ThemeId =
  'klassiker' | 'sverige' | 'mat' | 'kultur' | 'sport' | 'vardag' | 'natur' | 'kluriga' | 'skola';

export interface CategoryTheme {
  readonly id: ThemeId;
  readonly name: ContentLabel;
  /** `v2` themes are hidden from the MVP picker (Skola, PRD §10.2). */
  readonly phase: 'mvp' | 'v2';
}

export const CATEGORY_THEMES: readonly CategoryTheme[] = Object.freeze(
  (
    [
      ['klassiker', 'Klassiker', 'Classics', 'mvp'],
      ['sverige', 'Sverige', 'Sweden', 'mvp'],
      ['mat', 'Mat & dryck', 'Food & drink', 'mvp'],
      ['kultur', 'Kultur', 'Culture', 'mvp'],
      ['sport', 'Sport', 'Sport', 'mvp'],
      ['vardag', 'Vardag', 'Everyday life', 'mvp'],
      ['natur', 'Natur', 'Nature', 'mvp'],
      ['kluriga', 'Kul & kluriga', 'Fun & tricky', 'mvp'],
      ['skola', 'Skola', 'School', 'v2'],
    ] as const
  ).map(([id, sv, en, phase]) => Object.freeze({ id, name: Object.freeze({ sv, en }), phase })),
);
