#!/usr/bin/env node
// Secret scan (NFR-SEC-6). Fails if anything that looks like a private credential is in the
// working tree. Public client keys (Supabase publishable/anon key, PostHog project key) are fine.
// A line can opt out with the marker `secret-scan:allow` plus a reason.
//
//   node scripts/check-secrets.mjs            the working tree (npm run verify)
//   node scripts/check-secrets.mjs --staged   the staged files (pre-commit hook, BJ-346)
//   node scripts/check-secrets.mjs --history  every commit on every branch (weekly CI, BJ-346)
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PATTERNS = [
  ['private key block', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/],
  ['RevenueCat secret key', /\bsk_[A-Za-z0-9]{24,}\b/],
  ['Google service account', /"type":\s*"service_account"/],
  ['Slack token', /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ['Supabase access token', /\bsbp_[a-f0-9]{40}\b/],
  ['Sentry auth token', /\bsntry[su]_[A-Za-z0-9_+/=-]{20,}/],
  ['PostHog personal API key', /\bphx_[A-Za-z0-9]{30,}/],
  // Connection strings with a password (BJ-396). The local test default postgres:postgres is fine.
  [
    'database URL with a password',
    /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:@/'"]+:(?!postgres@)[^\s@/'"]{3,}@/,
  ],
  ['connection string password', /\b(?:Password|Pwd)=[^;\s'"]{6,}/],
  ['storage account key', /\bAccountKey=[A-Za-z0-9+/=]{20,}/],
  [
    'keystore password',
    /\b(?:storePassword|keyPassword|KEYSTORE_PASSWORD|KEY_PASSWORD)\b\s*[=:]?\s*['"][^'"$\s]{6,}['"]|\b(?:KEYSTORE_PASSWORD|KEY_PASSWORD)\s*=\s*[^\s$'"{][^\s]{5,}/,
  ],
  // A literal value assigned to one of our secret names (env files, YAML, code). References such
  // as ${{ secrets.X }}, placeholders (<…>, …) and empty values do not match.
  [
    'value assigned to a secret name',
    /\b(?:REVENUECAT_WEBHOOK_SECRET|SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|SUPABASE_ACCESS_TOKEN|SENTRY_AUTH_TOKEN|EXPO_TOKEN|REVENUECAT_SECRET_KEY|POSTHOG_PERSONAL_API_KEY)\s*[=:]\s*['"]?[A-Za-z0-9_\-+/=.]{16,}/,
  ],
];

/** File names that hold credentials by nature (keystores, private keys, env files). */
const SENSITIVE_PATHS = [
  ['env file', /(^|\/)\.env(\.(?!example$)[^/]+)?$/],
  ['Android keystore', /\.(jks|keystore)$/],
  ['certificate / key bundle', /\.(p12|pfx|p8)$/],
  ['service account key', /(^|\/)service[-_]?account[^/]*\.json$/i],
];

/** The kind of credential file `file` looks like, or null. */
export function sensitivePath(file) {
  return SENSITIVE_PATHS.find(([, re]) => re.test(file))?.[0] ?? null;
}
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g;

function jwtRole(payload) {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role;
  } catch {
    return undefined;
  }
}

/** The kinds of secret one line looks like (none for an opted-out line). */
function lineKinds(line) {
  // The marker needs a reason after it (BJ-396): a bare marker does not silence the scan.
  if (/secret-scan:allow\s+\S/.test(line)) return [];
  const kinds = PATTERNS.filter(([, re]) => re.test(line)).map(([name]) => name);
  for (const m of line.matchAll(JWT)) {
    const role = jwtRole(m[1]);
    if (role && role !== 'anon') kinds.push(`JWT with role "${role}"`);
  }
  return kinds;
}

/** Returns "file:line  kind" findings for one file's text. */
export function scanText(file, text) {
  if (text.includes('\0')) return []; // binary
  return text
    .split(/\r?\n/)
    .flatMap((line, i) => lineKinds(line).map((k) => `${file}:${i + 1}  ${k}`));
}

function git(cwd, args) {
  return execFileSync('git', args, { cwd, maxBuffer: 1 << 30 });
}

/** Findings in the staged version of each added or changed file (what the commit will hold). */
export function scanStaged(cwd = process.cwd()) {
  const files = git(cwd, ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
    .toString()
    .split('\0')
    .filter(Boolean);
  return files.flatMap((file) => {
    const kind = sensitivePath(file);
    const byName = kind ? [`${file}  ${kind} (must not be committed)`] : [];
    return [...byName, ...scanText(file, git(cwd, ['show', `:${file}`]).toString('utf8'))];
  });
}

/**
 * Findings in a `git log -p -U0 --format='commit %H'` text: each added line, and each file added
 * or changed under a credential file name. Reported as "<commit> file:line  kind".
 */
export function parseHistory(log) {
  const findings = new Set();
  let commit = '';
  let file = '';
  let pending = null; // a credential file name seen in a diff header, unless it is deleted
  let line = 0;
  const flush = () => {
    if (pending) findings.add(pending);
    pending = null;
  };
  for (const text of log.split(/\r?\n/)) {
    if (text.startsWith('commit ')) {
      flush();
      commit = text.slice(7, 17);
    } else if (text.startsWith('diff --git ')) {
      flush();
      file = text.slice(text.lastIndexOf(' b/') + 3);
      const kind = sensitivePath(file);
      if (kind) pending = `${commit} ${file}  ${kind} (must not be committed)`;
    } else if (text.startsWith('deleted file mode')) {
      pending = null;
    } else if (text.startsWith('@@ ')) {
      line = Number(/\+(\d+)/.exec(text)?.[1] ?? 0);
    } else if (text.startsWith('+') && !text.startsWith('+++ ')) {
      for (const kind of lineKinds(text.slice(1)))
        findings.add(`${commit} ${file}:${line}  ${kind}`);
      line += 1;
    }
  }
  flush();
  return [...findings];
}

/** Reviewed history findings (scripts/secret-history-allow.txt); a line needs a "# reason". */
export function parseAllowList(text) {
  return new Set(
    text
      .split(/\r?\n/)
      .map((line) => /^([^#].*?)\s+#\s*\S/.exec(line)?.[1]?.trim())
      .filter(Boolean),
  );
}

export function notAllowed(findings, allow) {
  return findings.filter((f) => !allow.has(f));
}

/** Findings in every commit reachable from any ref. */
export function scanHistory(cwd = process.cwd()) {
  const log = git(cwd, [
    'log',
    '--all',
    '-p',
    '-U0',
    '--no-color',
    '--no-renames',
    '--no-ext-diff',
    '--format=commit %H',
  ]).toString('utf8');
  return parseHistory(log);
}

function scanWorkingTree() {
  const files = execFileSync('git', [
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
  ])
    .toString()
    .split('\0')
    .filter(Boolean);
  const findings = [];
  for (const file of files) {
    const kind = sensitivePath(file);
    if (kind) findings.push(`${file}  ${kind} (must not be committed)`);
    try {
      if (statSync(file).size > 2_000_000) continue;
      findings.push(...scanText(file, readFileSync(file, 'utf8')));
    } catch {
      // deleted in the working tree
    }
  }
  return { findings, scope: `${files.length} files` };
}

function main() {
  const mode = process.argv[2];
  const { findings, scope } =
    mode === '--staged'
      ? { findings: scanStaged(), scope: 'staged files' }
      : mode === '--history'
        ? {
            findings: notAllowed(
              scanHistory(),
              parseAllowList(
                readFileSync(new URL('./secret-history-allow.txt', import.meta.url), 'utf8'),
              ),
            ),
            scope: 'git history',
          }
        : scanWorkingTree();
  if (findings.length) {
    console.error('Possible secrets found (NFR-SEC-6):\n' + findings.join('\n'));
    if (mode === '--history') {
      console.error('A secret in the history is leaked: rotate it first, then rewrite history.');
    }
    process.exit(1);
  }
  console.log(`secret scan: ${scope} clean`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
