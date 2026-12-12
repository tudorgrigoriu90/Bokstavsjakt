#!/usr/bin/env node
// Documentation checks (DOCS track). Pure check functions are exported for
// scripts/check-docs.test.mjs; running the file checks the repository and exits 1 on problems.
//   * ADRs (BJ-103, NFR-MAINT-4): template headings, Status Accepted, ≥ 1 rejected alternative.
//   * Per country, from the registry (BJ-425): the Play listing `docs/store/listing-<code>.md`
//     and the data-source README `supabase/seed/<code>/README.md`.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { capacityTables } from './capacity.mjs';
import { CONTACT_EMAIL } from './check-web.mjs';
import { readCountries } from './gen-countries.mjs';

const ADR_HEADINGS = ['## Context', '## Decision', '## Consequences', '## Alternatives'];

/** @param {string} name file name, e.g. "0001-stack.md" @param {string} text */
export function checkAdr(name, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  const isTemplate = name === '0000-template.md';
  if (!/^# ADR /.test(lines[0] ?? '')) problems.push(`${name}: first line must be "# ADR NNNN: …"`);
  for (const h of ADR_HEADINGS) {
    if (!lines.includes(h)) problems.push(`${name}: missing heading "${h}"`);
  }
  for (const field of ['Status', 'Date', 'Story', 'Requirements']) {
    if (!text.includes(`- **${field}:**`)) problems.push(`${name}: missing "- **${field}:**" line`);
  }
  if (isTemplate) return problems;

  const num = name.slice(0, 4);
  if (!(lines[0] ?? '').startsWith(`# ADR ${num}:`)) {
    problems.push(`${name}: title number must match the file number ${num}`);
  }
  if (!/^- \*\*Status:\*\* Accepted\b/m.test(text)) {
    problems.push(`${name}: Status must be "Accepted"`);
  }
  const alt = text.split('## Alternatives')[1] ?? '';
  const rows = alt
    .split(/\r?\n/)
    .filter((l) => l.startsWith('|'))
    .slice(2); // header + separator
  if (rows.length < 1) problems.push(`${name}: list at least one rejected alternative`);
  return problems;
}

// PRD §1.1: no competitor names in our design, copy or store texts.
const COMPETITOR_NAMES = ['stopots', 'gartic', 'fanatee', 'onmobio', 'letter rush', 'modex'];

/** @param {string} text @returns {string[]} the competitor names found (lower case) */
export function findCompetitorNames(text) {
  const lower = text.toLowerCase();
  return COMPETITOR_NAMES.filter((n) => lower.includes(n));
}

const WIREFRAME_SECTIONS = [
  '## Wireframe',
  '## Copy (sv)',
  '## States',
  '## Accessibility',
  '## Tokens and components',
];
// BJ-122 AC3 / FR-124 / OQ-25: no upsell from the letter reveal to the podium.
const IN_GAME_SCREENS = new Set(['07', '08', '09', '10', '11', '12']);

/** @param {string} name e.g. "08-answering.md" @param {string} text */
export function checkWireframe(name, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  for (const s of WIREFRAME_SECTIONS) {
    if (!lines.includes(s)) problems.push(`${name}: missing section "${s}"`);
  }
  if (!/```text\n[\s\S]*?\+[-=]+\+[\s\S]*?```/.test(text)) {
    problems.push(`${name}: needs a wireframe drawing in a \`\`\`text block`);
  }
  if (IN_GAME_SCREENS.has(name.slice(0, 2)) && /`upsell\./.test(text)) {
    problems.push(`${name}: in-game screens must not use upsell.* keys (FR-124)`);
  }
  return problems;
}

/** @param {string} readme docs/design/README.md @param {string[]} files files in docs/design */
export function checkDesignIndex(readme, files) {
  const problems = [];
  const screens = files.filter((f) => /^\d{2}-.+\.md$/.test(f));
  if (screens.length !== 19) {
    problems.push(`docs/design: expected 19 screen files (PRD §9.3), found ${screens.length}`);
  }
  for (const f of screens) {
    if (!readme.includes(`(${f})`)) problems.push(`docs/design/README.md: does not link ${f}`);
  }
  return problems;
}

/** @param {string} dir @param {RegExp} pattern */
function listFiles(dir, pattern) {
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => pattern.test(n))
        .sort()
    : [];
}

// ── Design tokens (BJ-123, NFR-ACC-2) ────────────────────────────────────────────────────
const HEX = /^#[0-9A-Fa-f]{6}$/;

/** WCAG 2.1 relative luminance of a #RRGGBB colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #RRGGBB colours (order does not matter). */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Checks docs/design/tokens.json: both themes define the same colours as #RRGGBB, and every
 * declared contrast pair meets its minimum in both themes.
 */
export function checkTokens(tokens) {
  const problems = [];
  const themes = Object.entries(tokens.color);
  const names = new Set(themes.flatMap(([, c]) => Object.keys(c)));
  for (const [theme, colours] of themes) {
    for (const n of names) {
      if (!(n in colours)) problems.push(`tokens: ${theme}.${n} is missing`);
      else if (!HEX.test(colours[n])) problems.push(`tokens: ${theme}.${n} is not #RRGGBB`);
    }
  }
  for (const { fg, bg, min } of tokens.contrastPairs) {
    for (const [theme, colours] of themes) {
      const [f, b] = [colours[fg], colours[bg]];
      if (f === undefined || b === undefined) {
        problems.push(`tokens: pair ${fg}/${bg} names an unknown token in ${theme}`);
      } else if (HEX.test(f) && HEX.test(b) && contrastRatio(f, b) < min) {
        const r = contrastRatio(f, b).toFixed(2);
        problems.push(`tokens ${theme}: ${fg} on ${bg} is ${r}:1, needs ${min}:1`);
      }
    }
  }
  return problems;
}

/** The contrast table embedded in docs/design/dark-theme.md (one row per pair). */
export function contrastTable(tokens) {
  const { light, dark } = tokens.color;
  const ratio = (c, p) => contrastRatio(c[p.fg], c[p.bg]);
  const rows = tokens.contrastPairs.map((p) => {
    const [l, d] = [ratio(light, p), ratio(dark, p)];
    const ok = l >= p.min && d >= p.min ? '✓' : '✗';
    return `| ${p.use} | \`${p.fg}\` on \`${p.bg}\` | ${p.min} | ${l.toFixed(2)} | ${d.toFixed(2)} | ${ok} |`;
  });
  return [
    '| Use | Pair | Min | Light | Dark | Pass |',
    '| --- | ---- | --- | ----- | ---- | ---- |',
    ...rows,
  ].join('\n');
}

// ── Markdown links and required docs (BJ-305, BJ-323, BJ-312, BJ-317) ───────────────────
/** Docs that must exist and be linked from the root README.md (grows as stories land). */
export const REQUIRED_DOCS = [
  'docs/API.md',
  'docs/COSTS.md',
  'docs/CAPACITY.md',
  'docs/PRIVACY.md',
  'docs/SECURITY-REVIEW.md',
  'docs/RELEASE.md',
  'docs/QA-CHECKLIST.md',
  'docs/OPEN-QUESTIONS.md',
];

/**
 * Repo-relative targets of relative markdown links (`[x](path)`), skipping inline code,
 * URLs with a scheme and pure anchors. @param {string} file e.g. "docs/COSTS.md"
 */
export function markdownLinks(file, text) {
  const out = [];
  const withoutCode = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const m of withoutCode.matchAll(/\]\(([^)\s]+)\)/g)) {
    const url = m[1] ?? '';
    if (url.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(url)) continue;
    out.push(
      normalize(join(dirname(file), url.replace(/#.*$/, '')))
        .split('\\')
        .join('/'),
    );
  }
  return out;
}

/**
 * @param {string} readme root README.md @param {string[]} required repo-relative paths
 * @param {(p: string) => boolean} exists
 */
export function checkRequiredDocs(readme, required, exists) {
  const problems = [];
  const linked = new Set(markdownLinks('README.md', readme));
  for (const doc of required) {
    if (!exists(doc)) problems.push(`missing ${doc}`);
    if (!linked.has(doc)) problems.push(`README.md does not link ${doc}`);
  }
  return problems;
}
// ── QA checklist (BJ-323, PRD §13 "Manual", §18) ──────────────────────────────────────────
const QA_TOPICS = [
  'TalkBack',
  'Återställ köp',
  'deep link',
  'Radera mina data',
  'notification',
  'device',
];
const QA_SCENARIOS = [
  'Majority report invalidates',
  'Å is not A',
  'Server-enforced Pro limit',
  'No lost answers',
];

/** @param {string} text docs/QA-CHECKLIST.md */
export function checkQaChecklist(text) {
  const problems = [];
  if (!/\|\s*Pass\/Fail\s*\|\s*Date\s*\|/.test(text)) {
    problems.push('QA-CHECKLIST.md: tables need "Pass/Fail" and "Date" columns');
  }
  const lower = text.toLowerCase();
  for (const t of [...QA_TOPICS, ...QA_SCENARIOS]) {
    if (!lower.includes(t.toLowerCase())) problems.push(`QA-CHECKLIST.md: does not cover "${t}"`);
  }
  return problems;
}

// ── Store listing (BJ-302, PRD §4, §1.1, FR-095) ─────────────────────────────────────────
/** Play's length limits in characters, the same for every language. */
const PLAY_LIMITS = { title: 30, short: 80, full: 4000 };

const registryFile = (code) => `packages/game-core/src/languages/${code}.json`;

/**
 * What the Play listing of a country must have (BJ-302, BJ-360, BJ-425), from its registry row:
 * the headings and phrases of `store`, Play's limits, the contact address and the path of the
 * country's privacy page. Null when the country has no `store`.
 * @param {{ store?: { headings: Record<string, string>, phrases: string[] } | null,
 *   web?: { privacy: string } | null }} definition
 */
function listingRules(definition) {
  const { store, web } = definition;
  if (!store) return null;
  return {
    limits: Object.entries(PLAY_LIMITS).map(([part, max]) => [store.headings[part], max]),
    full: store.headings.full,
    phrases: [
      ...store.phrases,
      CONTACT_EMAIL,
      ...(web ? [`/${web.privacy.replace(/\.html$/, '')}`] : []),
    ],
  };
}

let repoCountries;
/** The registry of this repository (read once). */
function ownCountries() {
  repoCountries ??= readCountries(fileURLToPath(new URL('..', import.meta.url)));
  return repoCountries;
}

/** Text of the ```text block under each "## <heading>" of the listing file. */
export function listingSections(text) {
  const out = {};
  for (const m of text.matchAll(/^## (.+)\n+```text\n([\s\S]*?)\n```/gm)) {
    out[m[1].trim()] = m[2] ?? '';
  }
  return out;
}

/**
 * @param {string} text docs/store/listing-<code>.md @param {string} [lang] country code
 * @param {{ code: string, definition: object }[]} [countries] the registry (`readCountries`)
 */
export function checkListing(text, lang = 'sv', countries = ownCountries()) {
  const problems = [];
  const rules = listingRules(countries.find((c) => c.code === lang)?.definition ?? {});
  if (rules === null) return [`listing: the registry has no "store" for "${lang}"`];
  const sections = listingSections(text);
  for (const [name, max] of rules.limits) {
    const body = sections[name];
    if (body === undefined) problems.push(`listing: missing "## ${name}" with a text block`);
    else if ([...body].length > max) {
      problems.push(`listing: "${name}" is ${[...body].length} characters (max ${max})`);
    }
  }
  const full = sections[rules.full] ?? '';
  for (const phrase of rules.phrases) {
    if (!full.toLowerCase().includes(phrase.toLowerCase())) {
      problems.push(`listing: full text lacks "${phrase}"`);
    }
  }
  for (const n of findCompetitorNames(text)) problems.push(`listing: mentions "${n}"`);
  return problems;
}

/**
 * The listings of the countries in the registry: an enabled country must have its listing, and
 * every listing that exists must pass `checkListing`. A country without `store` needs none.
 * @param {string} root repository root
 */
export function checkListings(root) {
  const problems = [];
  const countries = readCountries(root);
  for (const { code, definition } of countries) {
    const file = `docs/store/listing-${code}.md`;
    if (!definition.store) {
      if (definition.enabled) {
        problems.push(`${registryFile(code)}: an enabled country needs "store" (its Play listing)`);
      }
    } else if (existsSync(join(root, file))) {
      const text = readFileSync(join(root, file), 'utf8');
      for (const p of checkListing(text, code, countries)) {
        problems.push(p.replace(/^listing:/, `${file}:`));
      }
    } else if (definition.enabled) problems.push(`missing ${file}`);
  }
  return problems;
}

// ── Data-source README per country (BJ-425, owner requirement) ───────────────────────────
const SEED_README_COLUMNS = [
  'Licence',
  'URL',
  'Retrieved',
  'Entries',
  'Loaded into the database by',
];
const SEED_README_SECTIONS = ['## How to regenerate', '## How to apply to the live project'];

/**
 * `supabase/seed/<code>/README.md` says where the country's data comes from: a table with the
 * licence, URL, retrieval date, entry count and loading file of each source, and how to
 * regenerate and apply the data. Headings and columns are checked, not the wording.
 * @param {string} file repo-relative path @param {string} text
 */
export function checkSeedReadme(file, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  const cells = (line) => line.split('|').map((c) => c.trim());
  const header = lines.findIndex(
    (l) => l.startsWith('|') && SEED_README_COLUMNS.every((c) => cells(l).includes(c)),
  );
  if (header === -1) {
    problems.push(`${file}: needs a table with the columns ${SEED_README_COLUMNS.join(', ')}`);
  } else if (!(lines[header + 2] ?? '').startsWith('|')) {
    problems.push(`${file}: the data-source table has no rows`);
  }
  for (const section of SEED_README_SECTIONS) {
    if (!lines.includes(section)) problems.push(`${file}: missing section "${section}"`);
  }
  return problems;
}

/**
 * Every README in `supabase/seed/<code>/` passes `checkSeedReadme` and its links resolve; a
 * country of the registry that has seed lists (`pipeline/seed/<code>/`) or is enabled must
 * have one.
 * @param {string} root repository root
 */
export function checkSeedReadmes(root) {
  const problems = [];
  const readme = (code) => `supabase/seed/${code}/README.md`;
  const has = (p) => existsSync(join(root, p));
  for (const code of listFiles(join(root, 'supabase/seed'), /^[a-z]{2}$/)) {
    if (!has(readme(code))) continue;
    const text = readFileSync(join(root, readme(code)), 'utf8');
    problems.push(...checkSeedReadme(readme(code), text));
    for (const target of markdownLinks(readme(code), text)) {
      if (!has(target)) problems.push(`${readme(code)}: broken link to ${target}`);
    }
  }
  for (const { code, definition } of readCountries(root)) {
    if ((has(`pipeline/seed/${code}`) || definition.enabled) && !has(readme(code))) {
      problems.push(`missing ${readme(code)} (the pipeline build writes it)`);
    }
  }
  return problems;
}
// ── Generated blocks embedded in docs (BJ-123 contrast table, BJ-312 capacity) ──────────
/**
 * A doc that embeds generated output must contain it verbatim.
 * @param {string} file @param {string} doc @param {string} block @param {string} command
 */
export function checkEmbedded(file, doc, block, command) {
  return doc.includes(block)
    ? []
    : [`${file}: generated block is stale; paste the output of \`${command}\``];
}

// BJ-348 / OQ-68: the public pages name the controller but never carry a launch placeholder
// or a Swedish personal identity number (the owner is a sole trader).
const LEGAL_PLACEHOLDERS = ['fylls i före lansering', 'to be added before', 'TODO-DIRECTOR'];
const PERSONAL_NUMBER = /\b(?:19|20)?\d{6}[-+]\d{4}\b/;

/** @param {string} file @param {string} text @returns {string[]} */
export function checkLegalPage(file, text) {
  const problems = [];
  for (const p of LEGAL_PLACEHOLDERS) {
    if (text.includes(p)) problems.push(`${file}: placeholder "${p}" must be filled in`);
  }
  if (PERSONAL_NUMBER.test(text)) problems.push(`${file}: contains a personal identity number`);
  return problems;
}

/** Runs every check against the repository rooted at `root`. */
export function checkRepo(root) {
  const problems = [];
  const read = (p) => readFileSync(join(root, p), 'utf8');
  const exists = (p) => existsSync(join(root, p));

  for (const name of listFiles(join(root, 'docs/adr'), /^\d{4}-.+\.md$/)) {
    problems.push(...checkAdr(name, read(`docs/adr/${name}`)));
  }

  const designFiles = listFiles(join(root, 'docs/design'), /\.md$/);
  if (designFiles.length > 0) {
    const readme = designFiles.includes('README.md') ? read('docs/design/README.md') : '';
    problems.push(...checkDesignIndex(readme, designFiles));
    for (const f of designFiles) {
      const text = read(`docs/design/${f}`);
      if (/^\d{2}-/.test(f)) problems.push(...checkWireframe(f, text));
      for (const n of findCompetitorNames(text)) problems.push(`docs/design/${f}: mentions "${n}"`);
    }
  }

  if (existsSync(join(root, 'docs/design/tokens.json'))) {
    const tokens = JSON.parse(read('docs/design/tokens.json'));
    problems.push(...checkTokens(tokens));
    const doc = existsSync(join(root, 'docs/design/dark-theme.md'))
      ? read('docs/design/dark-theme.md')
      : '';
    problems.push(
      ...checkEmbedded(
        'docs/design/dark-theme.md',
        doc,
        contrastTable(tokens),
        'node scripts/check-docs.mjs --contrast-table',
      ),
    );
  }
  const capacity = exists('docs/CAPACITY.md') ? read('docs/CAPACITY.md') : '';
  problems.push(
    ...checkEmbedded('docs/CAPACITY.md', capacity, capacityTables(), 'node scripts/capacity.mjs'),
  );

  // Every relative link in docs/ markdown and the root README resolves; required docs exist.
  const mdFiles = ['README.md', ...walkMd(root, 'docs')];
  for (const f of mdFiles) {
    for (const target of markdownLinks(f, read(f))) {
      if (!exists(target)) problems.push(`${f}: broken link to ${target}`);
    }
  }
  problems.push(...checkRequiredDocs(read('README.md'), REQUIRED_DOCS, exists));
  if (exists('docs/QA-CHECKLIST.md'))
    problems.push(...checkQaChecklist(read('docs/QA-CHECKLIST.md')));
  problems.push(...checkListings(root));
  problems.push(...checkSeedReadmes(root));
  for (const f of listFiles(join(root, 'web'), /\.html$/)) {
    problems.push(...checkLegalPage(`web/${f}`, read(`web/${f}`)));
  }
  for (const f of mdFiles.filter((p) => p.startsWith('docs/store/'))) {
    for (const n of findCompetitorNames(read(f))) problems.push(`${f}: mentions "${n}"`);
  }
  return problems;
}

/** @param {string} root @param {string} dir repo-relative @returns {string[]} markdown files */
function walkMd(root, dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) => {
    const p = `${dir}/${d.name}`;
    if (d.isDirectory()) return walkMd(root, p);
    return d.name.endsWith('.md') ? [p] : [];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  if (process.argv[2] === '--contrast-table') {
    const tokens = JSON.parse(readFileSync(join(root, 'docs/design/tokens.json'), 'utf8'));
    console.log(contrastTable(tokens));
    process.exit(0);
  }
  const problems = checkRepo(root);
  if (problems.length > 0) {
    console.error(`check-docs: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('check-docs: ok');
}
