// Tests for scripts/check-docs.mjs (run by `node --test` from scripts/verify.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAdr,
  checkLegalPage,
  checkWireframe,
  checkDesignIndex,
  findCompetitorNames,
  contrastRatio,
  checkTokens,
  contrastTable,
  markdownLinks,
  checkRequiredDocs,
  checkQaChecklist,
  checkListing,
  checkEmbedded,
  checkListings,
  checkSeedReadme,
  checkSeedReadmes,
} from '../check-docs.mjs';
import { fileURLToPath } from 'node:url';
import { countryJson, registryPath, tree } from './helpers/tree.mjs';

test('checkEmbedded reports a stale generated block and names the command to regenerate it', () => {
  const block = '| a | b |\n| - | - |\n| 1 | 2 |';
  assert.deepEqual(checkEmbedded('docs/X.md', `intro\n\n${block}\n\nend`, block, 'node x'), []);
  assert.deepEqual(checkEmbedded('docs/X.md', 'intro\n\n| a | b |\n| 1 | 3 |', block, 'node x'), [
    'docs/X.md: generated block is stale; paste the output of `node x`',
  ]);
});

test('contrastRatio matches known WCAG values', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF'), 1);
  // PRD §9.2 quotes white on Dalaröd as "≈ 6.6:1"; the exact WCAG value is 6.54.
  assert.equal(contrastRatio('#FFFFFF', '#B3261E').toFixed(2), '6.54');
  assert.equal(contrastRatio('#777777', '#FFFFFF'), contrastRatio('#FFFFFF', '#777777'));
});

const TOKENS = {
  color: {
    light: { text: '#2A1E17', background: '#F7F1E6', muted: '#BBBBBB' },
    dark: { text: '#F7F1E6', background: '#13233D', muted: '#555555' },
  },
  contrastPairs: [{ fg: 'text', bg: 'background', min: 4.5, use: 'Body text' }],
};

test('checkTokens passes when every declared pair meets its minimum in both themes', () => {
  assert.deepEqual(checkTokens(TOKENS), []);
});

test('checkTokens reports failing pairs, unknown tokens and bad hex values', () => {
  const failing = structuredClone(TOKENS);
  failing.contrastPairs.push({ fg: 'muted', bg: 'background', min: 4.5, use: 'x' });
  failing.contrastPairs.push({ fg: 'nope', bg: 'background', min: 3, use: 'x' });
  failing.color.dark.text = 'white';
  const problems = checkTokens(failing).join('\n');
  assert.match(problems, /light: muted on background/);
  assert.match(problems, /dark: muted on background/);
  assert.match(problems, /nope/);
  assert.match(problems, /dark\.text/);
});

test('checkTokens requires both themes to define the same token names', () => {
  const t = structuredClone(TOKENS);
  delete t.color.dark.muted;
  assert.match(checkTokens(t).join('\n'), /dark.*muted/);
});

test('contrastTable renders one markdown row per pair and theme', () => {
  const table = contrastTable(TOKENS);
  assert.match(table, /\| Body text \| `text` on `background` \| 4\.5 \| /);
  assert.equal(table.split('\n').length, 3);
});

const GOOD_ADR = `# ADR 0001: Something

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-MAINT-4

## Context

Text.

## Decision

Text.

## Consequences

Text.

## Alternatives

| Option | Why not chosen |
| ------ | -------------- |
| Other  | Because.       |
`;

test('checkAdr accepts a complete ADR', () => {
  assert.deepEqual(checkAdr('0001-x.md', GOOD_ADR), []);
});

test('checkAdr reports a missing template heading', () => {
  const problems = checkAdr('0001-x.md', GOOD_ADR.replace('## Consequences', '## Results'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Consequences/);
});

test('checkAdr requires Status Accepted for numbered ADRs', () => {
  const problems = checkAdr('0002-x.md', GOOD_ADR.replace('Accepted', 'Proposed'));
  assert.match(problems.join('\n'), /Status/);
});

test('checkAdr allows any status in the template itself', () => {
  assert.deepEqual(checkAdr('0000-template.md', GOOD_ADR.replace('Accepted', 'Proposed')), []);
});

test('checkAdr requires at least one rejected alternative row', () => {
  const noRows = GOOD_ADR.replace('| Other  | Because.       |\n', '');
  assert.match(checkAdr('0003-x.md', noRows).join('\n'), /alternative/);
});

test('checkAdr requires the file name number to match the title', () => {
  assert.match(checkAdr('0004-x.md', GOOD_ADR).join('\n'), /number/);
});

const GOOD_WIREFRAME = `# 08 · Answering

## Wireframe

\`\`\`text
+------+
| box  |
+------+
\`\`\`

## Copy (sv)

| Key | sv |
| --- | -- |

## States

## Accessibility

## Tokens and components
`;

test('checkWireframe accepts a complete wireframe', () => {
  assert.deepEqual(checkWireframe('08-answering.md', GOOD_WIREFRAME), []);
});

test('checkWireframe reports missing sections and a missing drawing', () => {
  const text = GOOD_WIREFRAME.replace('## States\n', '').replace(/```text[\s\S]*?```/, '');
  const problems = checkWireframe('08-answering.md', text).join('\n');
  assert.match(problems, /States/);
  assert.match(problems, /wireframe drawing/);
});

test('checkWireframe forbids upsell keys on in-game screens only', () => {
  const text = GOOD_WIREFRAME + '\n| `upsell.roomFull` | x |\n';
  assert.match(checkWireframe('08-answering.md', text).join('\n'), /upsell/);
  assert.deepEqual(checkWireframe('15-store.md', text), []);
});

test('findCompetitorNames flags competitor names case-insensitively', () => {
  assert.deepEqual(findCompetitorNames('Inspired by STOPOTS and gartic'), ['stopots', 'gartic']);
  assert.deepEqual(findCompetitorNames('Tryck STOPP när du är klar'), []);
});

test('checkDesignIndex needs 19 numbered screens, all linked from the README', () => {
  const files = Array.from({ length: 19 }, (_, i) => `${String(i + 1).padStart(2, '0')}-s.md`);
  const readme = files.map((f) => `[x](${f})`).join('\n');
  assert.deepEqual(checkDesignIndex(readme, files), []);
  assert.match(checkDesignIndex(readme, files.slice(1)).join('\n'), /19/);
  assert.match(checkDesignIndex(readme.replace('(05-s.md)', ''), files).join('\n'), /05-s\.md/);
});

test('checkQaChecklist needs pass/fail + date columns, the key areas and the PRD §18 scenarios', () => {
  const good = [
    '| # | Check | Pass/Fail | Date | Notes |',
    'TalkBack, Återställ köp, deep link, Radera mina data, notification, device',
    'Majority report invalidates · Å is not A · Server-enforced Pro limit · No lost answers',
  ].join('\n');
  assert.deepEqual(checkQaChecklist(good), []);
  const problems = checkQaChecklist('| # | Check |').join('\n');
  assert.match(problems, /Pass\/Fail/);
  assert.match(problems, /TalkBack/);
  assert.match(problems, /Å is not A/);
});

test('markdownLinks returns repo-relative targets of relative links only', () => {
  const md =
    'See [a](RELEASE.md), [b](../README.md#x), [c](https://example.com), [d](#top), ' +
    '[e](store/changelog-template.md) and `[not](code.md)`.';
  assert.deepEqual(markdownLinks('docs/COSTS.md', md), [
    'docs/RELEASE.md',
    'README.md',
    'docs/store/changelog-template.md',
  ]);
});

test('checkRequiredDocs needs each required doc to exist and be linked from README.md', () => {
  const exists = (p) => p === 'docs/RELEASE.md';
  const readme = 'Read [the release process](docs/RELEASE.md).';
  assert.deepEqual(checkRequiredDocs(readme, ['docs/RELEASE.md'], exists), []);
  const problems = checkRequiredDocs('nothing', ['docs/RELEASE.md', 'docs/X.md'], exists).join(
    '\n',
  );
  assert.match(problems, /README\.md does not link docs\/RELEASE\.md/);
  assert.match(problems, /missing docs\/X\.md/);
});
const listing = (title, short, full) =>
  `# L\n\n## Titel\n\n\`\`\`text\n${title}\n\`\`\`\n\n## Kort beskrivning\n\n\`\`\`text\n${short}\n\`\`\`\n\n## Fullständig beskrivning\n\n\`\`\`text\n${full}\n\`\`\`\n`;
const FULL = 'Inga reklamavbrott. https://x/integritet info@nytta-ai.se';

test('checkListing accepts a listing within the Play limits with the required phrases', () => {
  assert.deepEqual(checkListing(listing('Bokstavsjakt', 'Ordspel', FULL)), []);
});

test('checkListing enforces the Play length limits in characters (å counts as one)', () => {
  const problems = checkListing(listing('Å'.repeat(31), 'x'.repeat(81), FULL)).join('\n');
  assert.match(problems, /Titel" is 31 characters \(max 30\)/);
  assert.match(problems, /Kort beskrivning" is 81/);
  assert.deepEqual(checkListing(listing('Å'.repeat(30), 'x'.repeat(80), FULL)), []);
});

test('checkListing requires the no-ads claim, support e-mail and policy link, and no competitors', () => {
  const problems = checkListing(listing('T', 'S', 'Bättre än Stopots!')).join('\n');
  assert.match(problems, /inga reklamavbrott/);
  assert.match(problems, /info@nytta-ai\.se/);
  assert.match(problems, /integritet/);
  assert.match(problems, /stopots/);
  assert.match(checkListing('# nothing').join('\n'), /missing "## Titel"/);
});

const listingRo = (title, short, full) =>
  `# L\n\n## Titlu\n\n\`\`\`text\n${title}\n\`\`\`\n\n## Descriere scurtă\n\n\`\`\`text\n${short}\n\`\`\`\n\n## Descriere completă\n\n\`\`\`text\n${full}\n\`\`\`\n`;

test('checkListing checks the Romanian listing with its own headings and phrases (BJ-360)', () => {
  const ok = 'Fără reclame. https://x/confidentialitate info@nytta-ai.se';
  assert.deepEqual(checkListing(listingRo('Kubi', 'Joc de cuvinte', ok), 'ro'), []);
  const problems = checkListing(listingRo('Ț'.repeat(31), 'S', 'Nimic'), 'ro').join('\n');
  assert.match(problems, /Titlu" is 31 characters \(max 30\)/);
  assert.match(problems, /fără reclame/);
  assert.match(problems, /confidentialitate/);
  assert.match(checkListing(listing('T', 'S', FULL), 'ro').join('\n'), /missing "## Titlu"/);
});

test('checkLegalPage flags launch placeholders and personal identity numbers (BJ-348)', () => {
  assert.deepEqual(checkLegalPage('web/a.html', '<p>Tudor Grigoriu, Växjö. 2026-12-06</p>'), []);
  const p = checkLegalPage(
    'web/a.html',
    '<!-- TODO-DIRECTOR: x --> [namn fylls i före lansering] 19900101-1234 900101+1234',
  ).join('\n');
  assert.match(p, /placeholder/);
  assert.match(p, /TODO-DIRECTOR/);
  assert.match(p, /personal identity number/);
});

// ── Store listings and data-source READMEs per country, from the registry (BJ-425) ───────
const XX_STORE = {
  playLocale: 'xx-XX',
  headings: { title: 'Titulo', short: 'Kurz', full: 'Voll' },
  phrases: ['ΧΩΡΊΣ διαφημίσεις'],
};
const XX_WEB = { privacy: 'xx-privacy.html', terms: 'xx-terms.html' };
const listingXx = (title, short, full) =>
  `# L\n\n## Titulo\n\n\`\`\`text\n${title}\n\`\`\`\n\n## Kurz\n\n\`\`\`text\n${short}\n\`\`\`\n\n## Voll\n\n\`\`\`text\n${full}\n\`\`\`\n`;
const XX_FULL = 'Χωρίς διαφημίσεις. https://x/xx-privacy info@nytta-ai.se';

test("checkListing takes headings and phrases from the registry, the limits are Play's", () => {
  const countries = [{ code: 'xx', definition: { store: XX_STORE, web: XX_WEB } }];
  assert.deepEqual(checkListing(listingXx('T', 'S', XX_FULL), 'xx', countries), []);
  const problems = checkListing(listingXx('Ω'.repeat(31), 'S', 'Nothing'), 'xx', countries);
  assert.deepEqual(problems, [
    'listing: "Titulo" is 31 characters (max 30)',
    'listing: full text lacks "ΧΩΡΊΣ διαφημίσεις"',
    'listing: full text lacks "info@nytta-ai.se"',
    'listing: full text lacks "/xx-privacy"',
  ]);
  // Without pages there is no policy link to ask for; without "store" there are no rules.
  const noWeb = [{ code: 'xx', definition: { store: XX_STORE, web: null } }];
  assert.deepEqual(
    checkListing(listingXx('T', 'S', 'χωρίς διαφημίσεις info@nytta-ai.se'), 'xx', noWeb),
    [],
  );
  assert.deepEqual(checkListing('x', 'yy', countries), [
    'listing: the registry has no "store" for "yy"',
  ]);
});

test('checkListings needs the listing of every enabled country and checks the ones that exist', (t) => {
  const root = tree(t, {
    [registryPath('aa')]: countryJson('aa', 1, { enabled: true, store: XX_STORE, web: XX_WEB }),
    [registryPath('bb')]: countryJson('bb', 2, { enabled: true, store: XX_STORE, web: XX_WEB }),
    [registryPath('cc')]: countryJson('cc', 3, { store: XX_STORE }),
    [registryPath('dd')]: countryJson('dd', 4, { store: XX_STORE }),
    [registryPath('ee')]: countryJson('ee', 5),
    [registryPath('ff')]: countryJson('ff', 6, { enabled: true }),
    'docs/store/listing-aa.md': listingXx('T', 'S', XX_FULL),
    'docs/store/listing-dd.md': listingXx('T', 'S'.repeat(81), XX_FULL.replace('/xx-privacy', '')),
  });
  assert.deepEqual(checkListings(root), [
    'missing docs/store/listing-bb.md',
    'docs/store/listing-dd.md: "Kurz" is 81 characters (max 80)',
    'packages/game-core/src/languages/ff.json: an enabled country needs "store" (its Play listing)',
  ]);
});

const SEED_README = `# Xx (\`xx\`): data sources

| Dictionary | File | Source | Licence | URL | Retrieved | Entries | Loaded into the database by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| \`stad\` | \`pipeline/seed/xx/stad.txt\` | Own list | CC0-1.0 | none | 2026-12-11 | 12 | [\`dictionary_entries.sql\`](dictionary_entries.sql) |

## How to regenerate

Run the build.

## How to apply to the live project

Run the SQL.
`;

test('checkSeedReadme needs the data-source table and the two how-to sections', () => {
  const file = 'supabase/seed/xx/README.md';
  assert.deepEqual(checkSeedReadme(file, SEED_README), []);
  assert.deepEqual(checkSeedReadme(file, SEED_README.replaceAll('\n', '\r\n')), []);
  const bad = SEED_README.replace('| Retrieved ', '').replace('## How to apply', '## Apply');
  assert.deepEqual(checkSeedReadme(file, bad), [
    `${file}: needs a table with the columns Licence, URL, Retrieved, Entries, Loaded into the database by`,
    `${file}: missing section "## How to apply to the live project"`,
  ]);
  const noRows = SEED_README.replace(/^\| `stad.*\n/m, '');
  assert.deepEqual(checkSeedReadme(file, noRows), [`${file}: the data-source table has no rows`]);
});

test('checkSeedReadmes needs a README for every country with seed lists or enabled, with working links', (t) => {
  const root = tree(t, {
    [registryPath('aa')]: countryJson('aa', 1, { enabled: true }),
    [registryPath('bb')]: countryJson('bb', 2),
    [registryPath('cc')]: countryJson('cc', 3),
    [registryPath('dd')]: countryJson('dd', 4, { enabled: true }),
    'pipeline/seed/bb/stad.txt': 'x',
    'supabase/seed/dd/README.md': SEED_README,
    'supabase/seed/dd/dictionary_entries.sql': '',
    'supabase/seed/ee/README.md': SEED_README,
  });
  assert.deepEqual(checkSeedReadmes(root), [
    'supabase/seed/ee/README.md: broken link to supabase/seed/ee/dictionary_entries.sql',
    'missing supabase/seed/aa/README.md (the pipeline build writes it)',
    'missing supabase/seed/bb/README.md (the pipeline build writes it)',
  ]);
});

test('the data-source READMEs and store listings of this repository pass', () => {
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  assert.deepEqual(checkSeedReadmes(repo), []);
  assert.deepEqual(checkListings(repo), []);
});
