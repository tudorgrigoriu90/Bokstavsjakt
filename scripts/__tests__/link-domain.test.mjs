// Tests for scripts/link-domain.mjs (BJ-411): invite links ready for an own domain, and the live
// domain test run before production (owner decision 2026-12-10, OQ-91).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyDomain, checkDomainLive, checkLinkConfig, linkConfig } from '../link-domain.mjs';

const projectSite = () => ({
  expo: {
    android: {
      package: 'se.nyttaai.kubi',
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: 'u.github.io', pathPrefix: '/Bokstavsjakt/r' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    ios: { associatedDomains: ['applinks:u.github.io'] },
    extra: { pagesDomain: 'u.github.io', pagesBaseUrl: 'https://u.github.io/Bokstavsjakt' },
  },
});

test('linkConfig reads host, path prefix and the pages base of a project site', () => {
  assert.deepEqual(linkConfig(projectSite()), {
    host: 'u.github.io',
    pathPrefix: '/Bokstavsjakt/r',
    pagesBaseUrl: 'https://u.github.io/Bokstavsjakt',
    customDomain: false,
  });
});

test('the current app.json and web/ are consistent', () => {
  assert.deepEqual(checkLinkConfig(projectSite(), null), []);
});

test('applyDomain moves every link setting to the domain root', () => {
  const next = applyDomain(projectSite(), 'Kubi.example.');
  assert.deepEqual(linkConfig(next), {
    host: 'kubi.example',
    pathPrefix: '/r',
    pagesBaseUrl: 'https://kubi.example',
    customDomain: true,
  });
  assert.deepEqual(next.expo.ios.associatedDomains, ['applinks:kubi.example']);
  assert.equal(next.expo.extra.pagesDomain, 'kubi.example');
  assert.deepEqual(checkLinkConfig(next, 'kubi.example\n'), []);
  // The input is not changed.
  assert.equal(linkConfig(projectSite()).host, 'u.github.io');
});

test('applyDomain refuses something that is not a domain', () => {
  for (const bad of ['', 'localhost', 'https://kubi.example', 'kubi.example/r', 'a b.se']) {
    assert.throws(() => applyDomain(projectSite(), bad), /domain/);
  }
});

test('checkLinkConfig names every place that disagrees', () => {
  const broken = applyDomain(projectSite(), 'kubi.example');
  broken.expo.ios.associatedDomains = ['applinks:other.example'];
  broken.expo.extra.pagesBaseUrl = 'https://other.example';
  assert.deepEqual(checkLinkConfig(broken, null), [
    'ios.associatedDomains must be ["applinks:kubi.example"]',
    'extra.pagesBaseUrl must be https://kubi.example',
    'web/CNAME must contain kubi.example (GitHub Pages custom domain)',
  ]);
  assert.deepEqual(checkLinkConfig(projectSite(), 'kubi.example'), [
    'web/CNAME exists but the app links still point to u.github.io',
  ]);
});

const FINGERPRINT = Array.from({ length: 32 }, () => 'AB').join(':');
const assetlinks = (fp = FINGERPRINT, pkg = 'se.nyttaai.kubi') =>
  JSON.stringify([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: [fp] },
    },
  ]);

function fakeFetch(pages) {
  return async (url) => {
    const page = pages[url];
    if (!page) return { ok: false, status: 404, headers: new Map(), text: async () => '' };
    return {
      ok: true,
      status: 200,
      headers: new Map([['content-type', page.type ?? 'text/html']]),
      text: async () => page.body ?? '<!doctype html>',
    };
  };
}

const live = (over = {}) => ({
  'https://kubi.example/.well-known/assetlinks.json': {
    type: 'application/json',
    body: assetlinks(),
  },
  'https://kubi.example/r/': {},
  'https://kubi.example/privacy': {},
  'https://kubi.example/integritet': {},
  'https://kubi.example/play/': {},
  ...over,
});

test('checkDomainLive passes a domain that serves everything the app needs', async () => {
  const errors = await checkDomainLive('kubi.example', 'se.nyttaai.kubi', fakeFetch(live()));
  assert.deepEqual(errors, []);
});

test('checkDomainLive reports missing pages, a placeholder fingerprint and a wrong package', async () => {
  const errors = await checkDomainLive(
    'kubi.example',
    'se.nyttaai.kubi',
    fakeFetch(
      live({
        'https://kubi.example/.well-known/assetlinks.json': {
          type: 'text/html',
          body: assetlinks('TODO-DIRECTOR', 'other.app'),
        },
        'https://kubi.example/play/': undefined,
      }),
    ),
  );
  assert.deepEqual(errors, [
    'assetlinks.json must be served as application/json (got text/html)',
    'assetlinks.json has no entry for se.nyttaai.kubi',
    'https://kubi.example/play/ answered 404',
  ]);
});

test('checkDomainLive rejects a placeholder fingerprint and broken JSON', async () => {
  const placeholder = await checkDomainLive(
    'kubi.example',
    'se.nyttaai.kubi',
    fakeFetch(
      live({
        'https://kubi.example/.well-known/assetlinks.json': {
          type: 'application/json',
          body: assetlinks('TODO-DIRECTOR'),
        },
      }),
    ),
  );
  assert.deepEqual(placeholder, [
    'assetlinks.json needs the SHA-256 fingerprint of the Play signing key (got TODO-DIRECTOR)',
  ]);
  const broken = await checkDomainLive(
    'kubi.example',
    'se.nyttaai.kubi',
    fakeFetch(
      live({
        'https://kubi.example/.well-known/assetlinks.json': {
          type: 'application/json',
          body: '{',
        },
      }),
    ),
  );
  assert.deepEqual(broken, ['assetlinks.json is not valid JSON']);
});

test('checkDomainLive reports a domain that cannot be reached', async () => {
  const errors = await checkDomainLive('kubi.example', 'se.nyttaai.kubi', async () => {
    throw new Error('getaddrinfo ENOTFOUND kubi.example');
  });
  assert.equal(errors.length, 5);
  assert.match(errors[0] ?? '', /could not reach .*ENOTFOUND/);
});

test('the published assetlinks.json names the app with the real Play signing fingerprint (BJ-449)', () => {
  const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
  const [entry] = read('web/.well-known/assetlinks.json');
  assert.equal(entry.target.package_name, read('app/app.json').expo.android.package);
  assert.ok(entry.target.sha256_cert_fingerprints.length > 0);
  for (const fp of entry.target.sha256_cert_fingerprints) {
    assert.match(fp, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  }
});
