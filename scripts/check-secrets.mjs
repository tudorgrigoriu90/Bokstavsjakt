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
];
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
