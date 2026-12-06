// Join-link fallback (FR-011, BJ-282): shows the room code, tries to open the app on phones, links
// to the store and to the browser game (straight there on computers).
// Pure helpers are exported for scripts/__tests__/check-web.test.mjs; the DOM part runs only in
// a browser. No network requests are made from this page.

// FR-021: 6 characters from an unambiguous alphabet (no 0/O/1/I/L). Must match the server.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{6}$`);

/** @param {unknown} input @returns {string | null} the upper-cased code, or null if invalid */
export function parseRoomCode(input) {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

/**
 * Finds the code in `/…/r/<CODE>`, `?code=<CODE>` or `#<CODE>` (the 404.html redirect uses
 * `?code=`). @param {{ pathname: string, search: string, hash: string }} loc
 */
export function codeFromLocation(loc) {
  const fromPath = /\/r\/([^/?#]+)\/?$/.exec(loc.pathname)?.[1];
  const fromQuery = new URLSearchParams(loc.search).get('code');
  const fromHash = loc.hash.replace(/^#/, '');
  const raw = fromPath ?? fromQuery ?? (fromHash || null);
  return raw === null ? null : parseRoomCode(decodeURIComponent(raw));
}

/**
 * The browser game (BJ-282) next to this page: /play/ is a single-page app whose start route reads
 * `?code=` and continues into its join flow. @param {string} code a valid room code
 */
export function playHref(code) {
  return `../play/?code=${encodeURIComponent(code)}`;
}

/**
 * Phones and tablets may have the app, so the page tries it first; anywhere else there is no app
 * and the browser game is the way in. @param {unknown} ua navigator.userAgent
 */
export function isMobileUserAgent(ua) {
  return typeof ua === 'string' && /Android|iPhone|iPad|iPod/i.test(ua);
}

/* global document, window */
function main() {
  const code = codeFromLocation(window.location);
  const show = (id) => document.getElementById(id)?.removeAttribute('hidden');
  if (code === null) {
    show('invalid');
    return;
  }
  for (const el of document.querySelectorAll('[data-code]')) el.textContent = code;
  const appLink = `bokstavsjakt://r/${code}`;
  for (const el of document.querySelectorAll('[data-app-link]')) el.setAttribute('href', appLink);
  const play = playHref(code);
  for (const el of document.querySelectorAll('[data-play-link]')) el.setAttribute('href', play);
  show('valid');
  if (!isMobileUserAgent(navigator.userAgent)) {
    // No app on a computer: go straight into the browser game's join flow.
    window.location.replace(play);
    return;
  }
  // Try the app once; if it is not installed nothing happens and the page stays visible.
  window.location.href = appLink;
}

if (typeof document !== 'undefined') main();
