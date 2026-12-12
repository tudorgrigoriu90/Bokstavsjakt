import { COUNTRY_CONTENT, CONTENT_LANGS } from './countries.gen';
import type { CountryContent } from './country';

export { CONTENT_LANGS };

/** A country that ships content. The list is generated from the `src/<code>/` folders. */
export type ContentLang = (typeof CONTENT_LANGS)[number];

const CONTENT: Readonly<Record<ContentLang, CountryContent>> = COUNTRY_CONTENT;

/** True for a country this build has content for (a registry country may not have any yet). */
export function isContentLang(value: unknown): value is ContentLang {
  return typeof value === 'string' && Object.hasOwn(CONTENT, value);
}

export function countryContent(lang: ContentLang): CountryContent {
  return CONTENT[lang];
}

/** One value per content country, built once: `build(lang, content)`. */
export function perCountry<T>(
  build: (lang: ContentLang, content: CountryContent) => T,
): Readonly<Record<ContentLang, T>> {
  return Object.freeze(
    Object.fromEntries(CONTENT_LANGS.map((lang) => [lang, build(lang, CONTENT[lang])])),
  ) as Readonly<Record<ContentLang, T>>;
}
