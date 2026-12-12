import { useMemo } from 'react';

import type { ApiErrorCode } from '../api/errors';
import { useSettings } from '../stores/settings';
import { DEFAULT_UI_LANGUAGE, dictionaries, type Language } from './languages';
import type { Dictionary, Params, PluralKey, TKey } from './types';

export type { PluralKey, TKey } from './types';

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

/**
 * Every dictionary has the two forms one/other. A language with more plural forms writes its
 * `_other` text so that it reads well for all of them (Romanian: 2–19 and 20+).
 */
export function pluralForm(count: number): 'one' | 'other' {
  return Math.abs(count) === 1 ? 'one' : 'other';
}

function resolve(language: Language, key: string): unknown {
  return lookup(dictionaries[language], key) ?? lookup(dictionaries[DEFAULT_UI_LANGUAGE], key);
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
  // BJ-410: without a date the ban message must not show its raw placeholder.
  if (code === 'banned' && params?.until === undefined) return tr('error.bannedNoDate');
  const key: TKey = `error.${code}`;
  return tr(key, params);
}

export function useLanguage(): Language {
  return useSettings((s) => s.language);
}

export { labelText, localeOf } from './label';
export { dictionaries, languageMeta, type Language } from './languages';
