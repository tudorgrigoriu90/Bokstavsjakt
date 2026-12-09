import Constants from 'expo-constants';

import type { Language } from '../stores/settings';

/**
 * App facts shown in "Om appen" (FR-113, BJ-253): version/build, the GitHub Pages policy links
 * (BJ-120: `/integritet`, `/privacy`, `/villkor`, `/terms`) and the contact address (FR-095).
 * Values come from `app.json` (`version`, `android.versionCode`, `extra.pagesBaseUrl`,
 * `extra.contactEmail`).
 */
export interface AppInfo {
  version: string;
  build: string;
  contactEmail: string;
  privacyUrl: (language: Language) => string;
  termsUrl: (language: Language) => string;
  /** Room invite link `<pagesBaseUrl>/r/<CODE>` (FR-011; web/r/ is the no-app fallback). */
  inviteUrl: (code: string) => string;
  /** Host of the Pages site, for App Links (`extra.pagesDomain`'s source of truth). */
  pagesHost: string;
}

/** Support address confirmed by the owner (BJ-235); `extra.contactEmail` in app.json wins. */
export const DEFAULT_CONTACT_EMAIL = 'info@nytta-ai.se';
const DEFAULT_PAGES_BASE_URL = 'https://tudorgrigoriu90.github.io/Bokstavsjakt';

interface ExpoConfigLike {
  version?: string;
  android?: { versionCode?: number };
  ios?: { buildNumber?: string };
  extra?: Record<string, unknown>;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export function readAppInfo(config: ExpoConfigLike | null | undefined): AppInfo {
  const extra = config?.extra ?? {};
  const base = str(extra.pagesBaseUrl);
  const pagesBase = (base?.startsWith('https://') ? base : DEFAULT_PAGES_BASE_URL).replace(
    /\/+$/,
    '',
  );
  const email = str(extra.contactEmail);
  const versionCode = config?.android?.versionCode;
  const build =
    versionCode !== undefined ? String(versionCode) : (str(config?.ios?.buildNumber) ?? 'dev');
  return {
    version: str(config?.version) ?? '0.0.0',
    build,
    contactEmail: email?.includes('@') ? email : DEFAULT_CONTACT_EMAIL,
    privacyUrl: (language) => `${pagesBase}/${PAGES[language].privacy}`,
    termsUrl: (language) => `${pagesBase}/${PAGES[language].terms}`,
    inviteUrl: (code) => `${pagesBase}/r/${code}`,
    // pagesBase always starts with https:// (checked above); `new URL().host` is not in RN.
    pagesHost: pagesBase.slice('https://'.length).split('/')[0] as string,
  };
}

/** The legal pages in each UI language (web/, BJ-360). */
const PAGES: Record<Language, { privacy: string; terms: string }> = {
  sv: { privacy: 'integritet', terms: 'villkor' },
  en: { privacy: 'privacy', terms: 'terms' },
  ro: { privacy: 'confidentialitate', terms: 'termeni' },
};

/** The running app's info (reads the bundled Expo config). */
export function getAppInfo(): AppInfo {
  return readAppInfo(Constants.expoConfig as ExpoConfigLike | null);
}
