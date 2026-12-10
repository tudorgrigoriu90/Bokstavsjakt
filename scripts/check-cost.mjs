#!/usr/bin/env node
// Cost and "no ads" invariant (BJ-313, NFR-COST-1..3, PRD §8.1): fails if any workspace
// package.json depends on an ad SDK, a paid/LLM API client or a tracking SDK we decided against.
// Every service we do use must be listed in docs/COSTS.md. Exits 1 on problems.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { toPosix } from './lib/paths.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Exact names or prefixes (ending in "/" or "*") that must never be installed, with why. */
export const DENY = [
  // Ads (PRD §8.1: no ads, ever; no ad SDK ships)
  ['react-native-google-mobile-ads', 'ad SDK'],
  ['expo-ads-admob', 'ad SDK'],
  ['expo-ads-facebook', 'ad SDK'],
  ['react-native-fbads', 'ad SDK'],
  ['react-native-admob', 'ad SDK'],
  ['react-native-applovin-max', 'ad SDK'],
  ['react-native-unity-ads', 'ad SDK'],
  ['react-native-ironsource*', 'ad SDK'],
  ['@react-native-admob/*', 'ad SDK'],
  ['@applovin/*', 'ad SDK'],
  ['@ironsource/*', 'ad SDK'],
  ['react-native-tracking-transparency', 'ad tracking (advertising id)'],
  ['react-native-advertising-id', 'ad tracking (advertising id)'],
  ['@react-native-firebase/analytics', 'advertising-id adjacent analytics (ADR-0008)'],
  ['react-native-fbsdk-next', 'tracking SDK'],
  // Runtime AI / LLM calls (NFR-COST-3)
  ['openai', 'paid LLM API'],
  ['@anthropic-ai/*', 'paid LLM API'],
  ['@google/generative-ai', 'paid LLM API'],
  ['@google/genai', 'paid LLM API'],
  ['@mistralai/*', 'paid LLM API'],
  ['cohere-ai', 'paid LLM API'],
  ['replicate', 'paid AI API'],
  ['ai', 'LLM SDK'],
  ['@ai-sdk/*', 'LLM SDK'],
  ['langchain', 'LLM framework'],
  ['@langchain/*', 'LLM framework'],
  // Paid services with no free tier fit for our scale
  ['@aws-sdk/*', 'paid cloud API (not in COSTS.md)'],
  ['aws-sdk', 'paid cloud API (not in COSTS.md)'],
  ['twilio', 'paid messaging API'],
  ['stripe', 'web checkout is not allowed for in-app digital goods (ADR-0003)'],
];

/** @param {string} name package name @returns {string | null} the reason it is denied */
export function deniedReason(name) {
  for (const [pattern, reason] of DENY) {
    if (pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern) {
      return reason;
    }
  }
  return null;
}

/** @param {string} file @param {Record<string, unknown>} pkg a parsed package.json */
export function checkPackage(file, pkg) {
  const problems = [];
  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    for (const name of Object.keys(pkg[field] ?? {})) {
      const reason = deniedReason(name);
      if (reason !== null) problems.push(`${file}: ${field} has "${name}" (${reason})`);
    }
  }
  return problems;
}

export function checkRepo(root) {
  const files = ['package.json'];
  for (const dir of ['packages', '.']) {
    const base = join(root, dir);
    for (const name of readdirSync(base)) {
      const p = toPosix(join(dir, name, 'package.json'));
      if (name !== 'node_modules' && existsSync(join(root, p))) files.push(p);
    }
  }
  return [...new Set(files)].flatMap((f) =>
    checkPackage(f, JSON.parse(readFileSync(join(root, f), 'utf8'))),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const problems = checkRepo(root);
  if (problems.length > 0) {
    console.error(
      `check-cost: ${problems.length} problem(s) — flag any bill-creating change to the ` +
        `Director first (NFR-COST-2)\n  ${problems.join('\n  ')}`,
    );
    process.exit(1);
  }
  console.log('check-cost: ok');
}
