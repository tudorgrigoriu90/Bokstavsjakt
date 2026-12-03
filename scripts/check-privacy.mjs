#!/usr/bin/env node
// Data-minimisation schema check (BJ-317, NFR-PRIV-1, LEG-1): fails if a migration declares a
// column for data we promise never to collect — e-mail, phone, postal address, location, IP
// address, advertising/device id or push token. Exits 1 on problems.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Column-name patterns that must not appear (matched against identifiers, case-insensitive). */
export const FORBIDDEN_COLUMNS = [
  [/(^|_)e_?mail(_?addr(ess)?)?$/, 'e-mail'],
  [/(^|_)phone|^msisdn$|^mobile(_number)?$/, 'phone number'],
  [/(^|_)(street|postal|post)_?(address|code)|^address$|^zip(code)?$/, 'postal address'],
  [/(^|_)(lat|latitude|lng|lon|longitude|geo|geolocation|location|gps)$/, 'location'],
  [/(^|_)ip(_?addr(ess)?)?$|^remote_addr$/, 'IP address'],
  [/(^|_)(advertising|ad|gaid|idfa|aaid)_?id$|^idfa$|^gaid$/, 'advertising id'],
  [/(^|_)device_?id$|^imei$|^android_id$/, 'device id'],
  [/push_?token|expo_?token|fcm_?token|apns_?token/, 'push token (ADR-0005)'],
];

/** Column names declared in CREATE TABLE bodies and ALTER TABLE … ADD COLUMN statements. */
export function declaredColumns(sql) {
  const clean = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const cols = [];
  for (const m of clean.matchAll(/create\s+table\s+[^(]+\(([\s\S]*?)\);/gi)) {
    for (const part of (m[1] ?? '').split(/,\s*\n/)) {
      const name = /^\s*"?([a-z_][a-z0-9_]*)"?\s+[a-z]/i.exec(part)?.[1];
      if (name && !/^(constraint|primary|unique|foreign|check|exclude)$/i.test(name)) {
        cols.push(name.toLowerCase());
      }
    }
  }
  for (const m of clean.matchAll(
    /add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi,
  )) {
    cols.push((m[1] ?? '').toLowerCase());
  }
  return cols;
}

/** @param {string} file @param {string} sql @returns {string[]} problems */
export function checkMigration(file, sql) {
  const problems = [];
  for (const col of declaredColumns(sql)) {
    for (const [re, what] of FORBIDDEN_COLUMNS) {
      if (re.test(col)) problems.push(`${file}: column "${col}" looks like ${what} (NFR-PRIV-1)`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const dir = join(root, 'supabase/migrations');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sql')) : [];
  const problems = files.flatMap((f) =>
    checkMigration(`supabase/migrations/${f}`, readFileSync(join(dir, f), 'utf8')),
  );
  if (problems.length > 0) {
    console.error(`check-privacy: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`check-privacy: ok (${files.length} migrations)`);
}
