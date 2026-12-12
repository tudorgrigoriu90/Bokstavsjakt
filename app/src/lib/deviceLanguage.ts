import { SELECTABLE_LANGUAGES, type Language } from '../stores/settings';

/** The phone's language when the app offers it (e.g. Romanian on a Romanian phone), else null. */
export function deviceLanguage(
  locale: string = Intl.DateTimeFormat().resolvedOptions().locale,
): Language | null {
  const code = locale.toLowerCase().split(/[-_]/)[0];
  return SELECTABLE_LANGUAGES.find((l) => l === code) ?? null;
}
