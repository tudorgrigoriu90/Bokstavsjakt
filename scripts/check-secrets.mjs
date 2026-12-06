#!/usr/bin/env node
// Secret scan (NFR-SEC-6). Fails if anything that looks like a private credential is in the
// working tree. Public client keys (Supabase publishable/anon key, PostHog project key) are fine.
// A line can opt out with the marker `secret-scan:allow` plus a reason.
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

/** Returns "file:line  kind" findings for one file's text. */
export function scanText(file, text) {
  const findings = [];
  if (text.includes('\0')) return findings; // binary
  text.split('\n').forEach((line, i) => {
    if (line.includes('secret-scan:allow')) return;
    for (const [name, re] of PATTERNS) {
      if (re.test(line)) findings.push(`${file}:${i + 1}  ${name}`);
    }
    for (const m of line.matchAll(JWT)) {
      const role = jwtRole(m[1]);
      if (role && role !== 'anon') findings.push(`${file}:${i + 1}  JWT with role "${role}"`);
    }
  });
  return findings;
}

function main() {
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
  if (findings.length) {
    console.error('Possible secrets found (NFR-SEC-6):\n' + findings.join('\n'));
    process.exit(1);
  }
  console.log(`secret scan: ${files.length} files clean`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
