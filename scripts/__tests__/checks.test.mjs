import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { scanText, sensitivePath } from '../check-secrets.mjs';
import {
  checkAppLanguages,
  checkDictionaries,
  dictionaryLeaves,
  findHardcoded,
} from '../check-i18n.mjs';
import { tree } from './helpers/tree.mjs';
import { blockingAdvisories } from '../audit-gate.mjs';
import { registeredPackages, unregistered } from '../check-deps.mjs';
import { checkBacklog, requirementIds } from '../check-backlog.mjs';

// Planted secrets are assembled at runtime so this file itself passes the scan.
const jwt = (role) =>
  [
    'eyJhbGciOiJIUzI1NiJ9',
    Buffer.from(JSON.stringify({ role })).toString('base64url'),
    'c2lnbmF0dXJlMTIz',
  ].join('.');

test('secret scan flags private credentials', () => {
  assert.equal(scanText('a', 'key = "' + 'sb_' + 'secret_abcdefghijkl"').length, 1);
  assert.equal(scanText('a', '-----BEGIN ' + 'PRIVATE KEY-----').length, 1);
  assert.equal(scanText('a', 'x ' + jwt('service_role')).length, 1);
});

test('secret scan flags the other tokens this project uses (BJ-316)', () => {
  const hex40 = 'a1b2c3d4e5'.repeat(4);
  assert.equal(scanText('a', 'token ' + 'sbp_' + hex40).length, 1); // Supabase access token
  assert.equal(scanText('a', 'SENTRY=' + 'sntrys_' + 'eyJpYXQiOjE3MDAwMDAwMDB9abc').length, 1);
  assert.equal(scanText('a', 'ph ' + 'phx_' + 'AbCdEfGhIjKlMnOpQrStUvWxYz0123').length, 1);
  assert.equal(scanText('a', 'REVENUECAT_WEBHOOK' + '_SECRET=' + 'q8Zr2LkP0aWm4NxT').length, 1);
  assert.equal(scanText('a', 'EXPO' + "_TOKEN: '" + 'Ab12Cd34Ef56Gh78Ij90' + "'").length, 1);
  // Documentation placeholders and secret references are fine.
  assert.deepEqual(scanText('a', 'supabase secrets set REVENUECAT_WEBHOOK_SECRET=…'), []);
  assert.deepEqual(scanText('a', 'EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}'), []);
  assert.deepEqual(scanText('a', 'REVENUECAT_WEBHOOK_SECRET=<your-secret>'), []);
});

test('secret scan flags credential files by name', () => {
  for (const f of ['.env', 'app/.env.local', 'upload.jks', 'android/app/release.keystore']) {
    assert.ok(sensitivePath(f), f);
  }
  for (const f of ['AuthKey_ABC123.p8', 'cert.p12', 'svc.pfx', 'service-account.json']) {
    assert.ok(sensitivePath(f), f);
  }
  for (const f of ['app/.env.example', 'docs/env.md', 'app/keystore.ts', 'README.md']) {
    assert.equal(sensitivePath(f), null, f);
  }
});

test('secret scan allows public keys, opt-outs and binaries', () => {
  assert.deepEqual(scanText('a', 'anon ' + jwt('anon')), []);
  assert.deepEqual(scanText('a', 'sb_publishable_abcdefghijklmnop'), []);
  assert.deepEqual(scanText('a', 'sb_' + 'secret_abcdefghijkl // secret-scan:allow fixture'), []);
  assert.deepEqual(scanText('a', 'sb_' + 'secret_abcdefghijkl\0'), []);
});

test('i18n check flags JSX text and user-facing string props', () => {
  const src = 'export const A = () => <Text title="Hej">Hej då</Text>;';
  assert.equal(findHardcoded('a.tsx', src).length, 2);
});

test('i18n check accepts translated text, emoji and ignored lines', () => {
  assert.deepEqual(
    findHardcoded('a.tsx', 'const A = () => <Text title={t("x")}>{t("y")}</Text>;'),
    [],
  );
  assert.deepEqual(findHardcoded('a.tsx', 'const A = () => <Text>🎉</Text>;'), []);
  assert.deepEqual(findHardcoded('a.tsx', 'const A = () => <Text>Å</Text>; // i18n-ignore'), []);
  assert.deepEqual(findHardcoded('a.tsx', 'const A = () => <View testID="Hej" />;'), []);
});

test('audit gate blocks unaccepted high/critical advisories only', () => {
  const report = {
    metadata: { vulnerabilities: { high: 1, critical: 1 } },
    vulnerabilities: {
      a: { severity: 'high' },
      b: { severity: 'moderate' },
      c: { severity: 'critical' },
    },
  };
  assert.deepEqual(blockingAdvisories(report, [], '2026-12-01'), ['a (high)', 'c (critical)']);
  const accepted = [
    { package: 'a', reason: 'dev only', expires: '2027-01-01' },
    { package: 'c', reason: 'old', expires: '2026-01-01' },
  ];
  assert.deepEqual(blockingAdvisories(report, accepted, '2026-12-01'), ['c (critical)']);
  assert.deepEqual(blockingAdvisories({ metadata: { vulnerabilities: {} } }, [], '2026-12-01'), []);
});

test('audit gate fails closed on a missing or empty report (BJ-396)', () => {
  const broken = ['npm audit gave no report (metadata missing)'];
  assert.deepEqual(blockingAdvisories({}, [], '2026-12-01'), broken);
  assert.deepEqual(blockingAdvisories(null, [], '2026-12-01'), broken);
  assert.deepEqual(blockingAdvisories({ error: { code: 'ENOAUDIT' } }, [], '2026-12-01'), broken);
});

test('secret scan knows connection strings and keystore passwords (BJ-396)', () => {
  const at = (s) => s.replace('#AT#', '@');
  assert.equal(
    scanText('a', at('DATABASE_URL=postgres://app:s3cretPassw0rd#AT#host.example.com:5432/db'))
      .length,
    1,
  );
  assert.equal(
    scanText(
      'a',
      at('url: "postgresql://postgres.abcd:LongPass123#AT#aws-0-eu.pooler.supabase.com/postgres"'),
    ).length,
    1,
  );
  // Local test databases with the well-known default are fine.
  assert.deepEqual(scanText('a', at('postgres://postgres:postgres#AT#localhost:5432/x')), []);
  assert.equal(scanText('a', 'store' + 'Password "hunter2hunter2"').length, 1);
  assert.equal(scanText('a', 'KEYSTORE_' + "PASSWORD='correcthorsebattery'").length, 1);
  assert.deepEqual(
    scanText('a', 'KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}'),
    [],
  );
  assert.equal(scanText('a', 'Server=db;User Id=sa;Pass' + 'word=Sup3rS3cret!;').length, 1);
  assert.equal(
    scanText('a', 'DefaultEndpointsProtocol=https;AccountName=x;Account' + 'Key=' + 'A'.repeat(40))
      .length,
    1,
  );
});

test('an allow marker needs a reason (BJ-396)', () => {
  const planted = 'sb_' + 'secret_abcdefghijkl';
  assert.equal(scanText('a', `${planted} // secret-scan:allow`).length, 1);
  assert.equal(scanText('a', `${planted} // secret-scan:allow   `).length, 1);
  assert.deepEqual(scanText('a', `${planted} // secret-scan:allow test fixture`), []);
});

test('dependency register requires every production dependency', () => {
  const reg = registeredPackages('| Package | x |\n| `zod` | MIT | 50 kB | schemas |\n');
  const manifests = [
    {
      path: 'p/package.json',
      json: { dependencies: { zod: '1', left: '1', '@bokstavsjakt/x': '1' } },
    },
    { path: 'q/package.json', json: {} },
  ];
  assert.deepEqual(unregistered(manifests, reg), ['left (p/package.json)']);
});

const prd = 'FR-001 x. NFR-ACC-1..2 y. LEG-1 z.';
const story = (key, extra = '') =>
  `### ${key} · T\n\n- **Type:** Story · **Priority:** High · **Phase:** 0 · **Estimate:** 2 SP\n- **Status:** TODO\n- **Depends on:** ${extra || 'none'}\n`;
const matrix = (rows) =>
  '## Traceability matrix\n\n| ID | R | P | Stories |\n| -- | - | - | ------- |\n' +
  rows.map(([id, s]) => `| ${id} | r | MVP | ${s} |`).join('\n');

test('requirementIds expands ranges', () => {
  assert.deepEqual([...requirementIds(prd)].sort(), ['FR-001', 'LEG-1', 'NFR-ACC-1', 'NFR-ACC-2']);
});

test('backlog check passes a fully traced acyclic backlog', () => {
  const backlog =
    story('BJ-1') +
    story('BJ-2', 'BJ-1') +
    matrix([
      ['FR-001', 'BJ-1'],
      ['NFR-ACC-1', 'BJ-2'],
      ['NFR-ACC-2', 'BJ-2'],
      ['LEG-1', 'BJ-1, BJ-2'],
    ]);
  assert.deepEqual(checkBacklog(prd, backlog).errors, []);
});

test('backlog check reports gaps, unknown keys, cycles, estimates and statuses', () => {
  const backlog =
    story('BJ-1', 'BJ-2') +
    story('BJ-2', 'BJ-1').replace('2 SP', '8 SP').replace('TODO', 'MAYBE') +
    story('BJ-3', 'BJ-9') +
    matrix([
      ['FR-001', 'BJ-7'],
      ['NFR-ACC-1', 'BJ-1'],
    ]);
  const { errors } = checkBacklog(prd, backlog);
  for (const expected of [
    'NFR-ACC-2 is not traced',
    'LEG-1 is not traced',
    'unknown story BJ-7',
    'BJ-2: invalid status',
    'BJ-2: estimate',
    'BJ-3: unknown dependency BJ-9',
    'dependency cycle',
  ]) {
    assert.ok(
      errors.some((e) => e.includes(expected)),
      `missing error: ${expected}\n${errors.join('\n')}`,
    );
  }
  assert.deepEqual(checkBacklog(prd, '').errors.includes('no stories found'), true);
});

// ── App text files, every language against sv.ts (FR-162, BJ-425) ────────────────────────
const SV_TS = `/** Swedish. */
export const sv = {
  common: { cancel: 'Avbryt', points: '{count} p', 'quoted-key': \`Hej {name}\` },
  home: { title: 'Hem', players_one: '{count} spelare', players_other: '{count} spelare' },
} as const;
export const svMeta = { name: 'Svenska' };
`;
const xxTs = (body) => `import type { Dictionary } from './types';
export const xx: Dictionary = ${body};
`;
const XX_GOOD = `{
  common: { cancel: 'Ακύρωση', points: '{count} π', 'quoted-key': 'Γεια {name}' },
  home: { title: 'Αρχική', players_one: '{count} παίκτης', players_other: '{count} παίκτες' },
}`;

test('dictionaryLeaves reads the exported object of a language file as dotted keys', () => {
  const { leaves, problems } = dictionaryLeaves('app/src/i18n/sv.ts', SV_TS);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    [...leaves],
    [
      ['common.cancel', 'Avbryt'],
      ['common.points', '{count} p'],
      ['common.quoted-key', 'Hej {name}'],
      ['home.title', 'Hem'],
      ['home.players_one', '{count} spelare'],
      ['home.players_other', '{count} spelare'],
    ],
  );
});

test('dictionaryLeaves reports what it cannot read instead of skipping it', () => {
  const file = 'app/src/i18n/xx.ts';
  const text = xxTs("{ a: { ...base, b: 'x', c: 1, [k]: 'y', d: 'p' + q, e: `t${u}` } }");
  assert.deepEqual(dictionaryLeaves(file, text).problems, [
    `${file}:2  "a": only "key: 'text'" and "key: { … }" entries can be checked`,
    `${file}:2  "a.c" must be a plain string or an object of strings`,
    `${file}:2  "a": only "key: 'text'" and "key: { … }" entries can be checked`,
    `${file}:2  "a.d" must be a plain string or an object of strings`,
    `${file}:2  "a.e" must be a plain string or an object of strings`,
  ]);
  assert.deepEqual(dictionaryLeaves(file, 'export const yy = {};').problems, [
    `${file}: no "export const xx = { … }"`,
  ]);
});

test('checkDictionaries accepts a language with the keys and placeholders of sv', () => {
  assert.deepEqual(checkDictionaries({ sv: SV_TS, xx: xxTs(XX_GOOD) }), []);
});

test('checkDictionaries reports missing and unknown keys, changed placeholders and empty text', () => {
  const bad = XX_GOOD.replace("cancel: 'Ακύρωση', ", '')
    .replace("'{count} π'", "'{points} π'")
    .replace("'Αρχική'", "'  '")
    .replace('home: {', "home: { extra: 'x',");
  assert.deepEqual(checkDictionaries({ sv: SV_TS, xx: xxTs(bad), en: xxTs(XX_GOOD) }), [
    'app/src/i18n/en.ts: no "export const en = { … }"',
    'app/src/i18n/xx.ts: missing key "common.cancel"',
    'app/src/i18n/xx.ts: "common.points" must keep the placeholders {count} of sv.ts (has {points})',
    'app/src/i18n/xx.ts: "home.title" is empty',
    'app/src/i18n/xx.ts: unknown key "home.extra" (not in sv.ts)',
  ]);
  assert.deepEqual(checkDictionaries({ xx: xxTs(XX_GOOD) }), ['app/src/i18n/sv.ts is missing']);
});

test('checkAppLanguages checks every two-letter .ts file of the directory', (t) => {
  const root = tree(t, {
    'i18n/sv.ts': SV_TS,
    'i18n/xx.ts': xxTs(XX_GOOD),
    'i18n/yy.ts': xxTs(XX_GOOD).replace('const xx', 'const yy').replace("'Αρχική'", "''"),
    'i18n/index.ts': 'export const nothing = 1;',
    'i18n/xx.test.ts': 'broken',
    'i18n/types.ts': 'export type X = 1;',
  });
  assert.deepEqual(checkAppLanguages(`${root}/i18n`), {
    languages: ['sv', 'xx', 'yy'],
    problems: ['app/src/i18n/yy.ts: "home.title" is empty'],
  });
});

test('the app text files of this repository have the keys and placeholders of sv.ts', () => {
  const dir = fileURLToPath(new URL('../../app/src/i18n', import.meta.url));
  const { languages, problems } = checkAppLanguages(dir);
  assert.deepEqual(problems, []);
  for (const lang of ['sv', 'en', 'ro']) assert.ok(languages.includes(lang), lang);
});
