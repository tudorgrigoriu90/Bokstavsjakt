#!/usr/bin/env node
// Invite links and the own domain (BJ-411, OQ-91). The owner buys a domain before production; until
// then links use the GitHub project site. Everything that names the link host lives in app/app.json
// (Android intent filter, iOS associated domains, extra.pagesBaseUrl / pagesDomain) plus web/CNAME
// for GitHub Pages, and must agree:
//
//   node scripts/link-domain.mjs                 consistency check (part of `npm run verify`)
//   node scripts/link-domain.mjs --set <domain>  moves every link setting to https://<domain>/
//   node scripts/link-domain.mjs --live <domain> production test of the live domain (RELEASE.md)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP_JSON = join(ROOT, 'app/app.json');
const CNAME = join(ROOT, 'web/CNAME');
const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const FINGERPRINT = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;
/** Pages the app links to on the domain: join fallback, privacy (en/sv) and the browser game. */
const LIVE_PAGES = ['r/', 'privacy', 'integritet', 'play/'];

function httpsFilter(appJson) {
  for (const filter of appJson.expo.android.intentFilters ?? []) {
    const data = (filter.data ?? []).find((d) => d.scheme === 'https');
    if (data) return { filter, data };
  }
  throw new Error('app.json has no https intent filter');
}

/** Host, path prefix and pages base the app uses for invite links. */
export function linkConfig(appJson) {
  const { data } = httpsFilter(appJson);
  return {
    host: data.host,
    pathPrefix: data.pathPrefix,
    pagesBaseUrl: appJson.expo.extra.pagesBaseUrl,
    customDomain: data.pathPrefix === '/r',
  };
}

/** A copy of app.json with every link setting on https://<domain>/ (links at /r/<CODE>). */
export function applyDomain(appJson, domain) {
  const host = String(domain).trim().toLowerCase().replace(/\.$/, '');
  if (!DOMAIN.test(host)) throw new Error(`not a domain name: "${domain}"`);
  const next = structuredClone(appJson);
  const { filter, data } = httpsFilter(next);
  data.host = host;
  data.pathPrefix = '/r';
  filter.autoVerify = true;
  next.expo.ios.associatedDomains = [`applinks:${host}`];
  next.expo.extra.pagesDomain = host;
  next.expo.extra.pagesBaseUrl = `https://${host}`;
  return next;
}

/** Problems between app.json and web/CNAME (`cname` is the file's text, or null when absent). */
export function checkLinkConfig(appJson, cname) {
  const errors = [];
  const { host, pathPrefix, customDomain } = linkConfig(appJson);
  const { filter } = httpsFilter(appJson);
  const base = customDomain
    ? `https://${host}`
    : `https://${host}${pathPrefix.replace(/\/r$/, '')}`;
  if (filter.autoVerify !== true) errors.push('the https intent filter needs autoVerify: true');
  const associated = [`applinks:${host}`];
  if (JSON.stringify(appJson.expo.ios?.associatedDomains) !== JSON.stringify(associated)) {
    errors.push(`ios.associatedDomains must be ${JSON.stringify(associated)}`);
  }
  if (appJson.expo.extra.pagesBaseUrl !== base) errors.push(`extra.pagesBaseUrl must be ${base}`);
  if (appJson.expo.extra.pagesDomain !== host) errors.push(`extra.pagesDomain must be ${host}`);
  const written = cname?.trim() || null;
  if (customDomain && written !== host) {
    errors.push(`web/CNAME must contain ${host} (GitHub Pages custom domain)`);
  }
  if (!customDomain && written) {
    errors.push(`web/CNAME exists but the app links still point to ${host}`);
  }
  return errors;
}

function assetlinkErrors(body, type, pkg) {
  const errors = [];
  if (!type.includes('application/json')) {
    errors.push(`assetlinks.json must be served as application/json (got ${type || 'nothing'})`);
  }
  let list;
  try {
    list = JSON.parse(body);
  } catch {
    return [...errors, 'assetlinks.json is not valid JSON'];
  }
  const entry = (Array.isArray(list) ? list : []).find(
    (e) =>
      e?.target?.package_name === pkg &&
      e.relation?.includes('delegate_permission/common.handle_all_urls'),
  );
  if (!entry) return [...errors, `assetlinks.json has no entry for ${pkg}`];
  const prints = entry.target.sha256_cert_fingerprints ?? [];
  if (prints.length === 0 || !prints.every((p) => FINGERPRINT.test(p))) {
    errors.push(
      `assetlinks.json needs the SHA-256 fingerprint of the Play signing key (got ${prints.join(', ') || 'none'})`,
    );
  }
  return errors;
}

/**
 * The production test of the domain: Android verifies App Links against
 * https://<domain>/.well-known/assetlinks.json, and the app opens the join fallback, the privacy
 * pages and the browser game there. Returns the problems found (empty = ready).
 */
export async function checkDomainLive(domain, pkg, fetchFn = fetch) {
  const errors = [];
  // Android refuses a redirected assetlinks.json; the pages may redirect (e.g. to add a slash).
  const get = async (url, redirect = 'follow') => {
    try {
      const res = await fetchFn(url, { redirect });
      return {
        res,
        body: res.ok ? await res.text() : '',
        type: res.headers.get('content-type') ?? '',
      };
    } catch (err) {
      errors.push(`could not reach ${url}: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };
  const linksUrl = `https://${domain}/.well-known/assetlinks.json`;
  const links = await get(linksUrl, 'manual');
  if (links && !links.res.ok) errors.push(`${linksUrl} answered ${links.res.status}`);
  else if (links) errors.push(...assetlinkErrors(links.body, links.type, pkg));
  for (const page of LIVE_PAGES) {
    const url = `https://${domain}/${page}`;
    const got = await get(url);
    if (got && !got.res.ok) errors.push(`${url} answered ${got.res.status}`);
  }
  return errors;
}

async function main(argv) {
  const appJson = JSON.parse(readFileSync(APP_JSON, 'utf8'));
  const [flag, domain] = argv;
  if (flag === '--set') {
    const next = applyDomain(appJson, domain);
    const host = linkConfig(next).host;
    writeFileSync(APP_JSON, `${JSON.stringify(next, null, 2)}\n`);
    writeFileSync(CNAME, `${host}\n`);
    console.log(`link domain set to ${host}: app/app.json and web/CNAME updated`);
    return 0;
  }
  if (flag === '--live') {
    const host = domain ?? linkConfig(appJson).host;
    const errors = await checkDomainLive(host, appJson.expo.android.package);
    for (const e of errors) console.error(`✖ ${e}`);
    if (errors.length === 0) console.log(`domain ${host}: ready for production`);
    return errors.length === 0 ? 0 : 1;
  }
  const cname = existsSync(CNAME) ? readFileSync(CNAME, 'utf8') : null;
  const errors = checkLinkConfig(appJson, cname);
  for (const e of errors) console.error(`✖ ${e}`);
  const { host, customDomain } = linkConfig(appJson);
  if (errors.length === 0) {
    console.log(`link domain: ${host}${customDomain ? '' : ' (GitHub project site until OQ-91)'}`);
  }
  return errors.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
