// Language links on the legal pages (BJ-425). A page is written with links to the language
// versions that existed then; this script replaces them with the current list from
// languages.gen.js, so a new country adds its own pages and edits no other page. Without
// scripts the written links stay, and every page links at least the English version.
// The pure helper is exported for scripts/__tests__/check-web.test.mjs; the DOM part runs only
// in a browser. No network requests are made from this page.
import { LANGUAGES } from './languages.gen.js';

/**
 * The same page in the other languages.
 * @param {readonly { lang: string, name: string, privacy: string, terms: string }[]} languages
 * @param {string} kind which page: "privacy" or "terms"
 * @param {string} own language of the page that shows the links (`<html lang>`)
 * @returns {{ lang: string, name: string, href: string }[]}
 */
export function otherVersions(languages, kind, own) {
  return languages
    .filter((l) => l.lang !== own && typeof l[kind] === 'string')
    .map((l) => ({ lang: l.lang, name: l.name, href: l[kind] }));
}

/* global document */
function main() {
  const own = document.documentElement.lang;
  for (const nav of document.querySelectorAll('nav[data-versions]')) {
    const versions = otherVersions(LANGUAGES, nav.getAttribute('data-versions') ?? '', own);
    if (versions.length === 0) continue;
    const links = versions.flatMap((v, i) => {
      const a = document.createElement('a');
      a.setAttribute('href', v.href);
      a.setAttribute('lang', v.lang);
      a.textContent = v.name;
      return i === 0 ? [a] : [' · ', a];
    });
    nav.replaceChildren(...links);
    // The same list for search engines that run scripts.
    for (const old of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) {
      old.remove();
    }
    for (const v of versions) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', v.lang);
      link.setAttribute('href', v.href);
      document.head.append(link);
    }
  }
}

if (typeof document !== 'undefined') main();
