import { useMemo } from 'react';

import type { ApiErrorCode } from '../api/errors';
import { useSettings, type Language } from '../stores/settings';
import { en } from './en';
import { ro } from './ro';
import { sv } from './sv';
import type { Dictionary, Params, PluralKey, TKey } from './types';

export type { PluralKey, TKey } from './types';

export const dictionaries: Record<Language, Dictionary> = { sv, en, ro };

export interface Translate {
  (key: TKey, params?: Params): string;
  (key: PluralKey, params: Params & { count: number }): string;
}

function lookup(dict: Dictionary, key: string): unknown {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/** Fills `{name}` placeholders; unknown placeholders are left as-is so gaps are visible. */
export function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

/** sv/en use one/other; ro has one/few/other but its `_other` texts read well for both. */
export function pluralForm(count: number): 'one' | 'other' {
  return Math.abs(count) === 1 ? 'one' : 'other';
}

function resolve(language: Language, key: string): unknown {
  return lookup(dictionaries[language], key) ?? lookup(dictionaries.sv, key);
}

export function translate(language: Language, key: TKey | PluralKey, params?: Params): string {
  let value = resolve(language, key);
  if (value === undefined && typeof params?.count === 'number') {
    value = resolve(language, `${key}_${pluralForm(params.count)}`);
  }
  if (typeof value === 'string') return interpolate(value, params);
  return key; // unreachable for typed keys; visible fallback for bad data
}

export function makeT(language: Language): Translate {
  return ((key: TKey | PluralKey, params?: Params) =>
    translate(language, key, params)) as Translate;
}

/** Translate outside React (stores, error handlers) with the current Settings language. */
export function t(key: TKey, params?: Params): string;
export function t(key: PluralKey, params: Params & { count: number }): string;
export function t(key: TKey | PluralKey, params?: Params): string {
  return translate(useSettings.getState().language, key, params);
}

/** Hook: re-renders when the language changes in Settings (runtime switch, no restart). */
export function useT(): Translate {
  const language = useSettings((s) => s.language);
  return useMemo(() => makeT(language), [language]);
}

/** Friendly copy for an API error code (`error.<code>`), never the raw code. */
export function errorMessage(tr: Translate, code: ApiErrorCode, params?: Params): string {
  const key: TKey = `error.${code}`;
  return tr(key, params);
}

export function useLanguage(): Language {
  return useSettings((s) => s.language);
}

export { labelText, localeOf } from './label';

/** Each language is named in itself (an autonym), so it reads the same in every UI language. */
export const LANGUAGE_NAMES: Record<Language, TKey> = {
  sv: 'settings.languageSv',
  en: 'settings.languageEn',
  ro: 'settings.languageRo',
};

/** A flag beside each language, so a player who reads neither finds theirs (BJ-362). */
export const LANGUAGE_FLAGS: Record<Language, string> = { sv: '🇸🇪', en: '🇬🇧', ro: '🇷🇴' };

/** The language's name in the UI language ("Romanian", "rumänska"); shown under the autonym. */
export const LANGUAGE_NAMES_LOCAL: Record<Language, TKey> = {
  sv: 'settings.languageNameSv',
  en: 'settings.languageNameEn',
  ro: 'settings.languageNameRo',
};
