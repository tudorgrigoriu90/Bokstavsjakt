#!/usr/bin/env node
// NFR-MAINT-5: every production dependency of every workspace is registered in
// docs/DEPENDENCIES.md (one table row per package with licence, size and reason).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { toPosix } from './lib/paths.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Package names registered in the DEPENDENCIES.md table (first column, in backticks). */
export function registeredPackages(markdown) {
  return new Set([...markdown.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map((m) => m[1]));
}

/** Production dependencies (excluding internal workspaces) missing from the register. */
export function unregistered(manifests, registered) {
  const missing = [];
  for (const { path, json } of manifests) {
    for (const name of Object.keys(json.dependencies ?? {})) {
      if (name.startsWith('@bokstavsjakt/')) continue;
      if (!registered.has(name)) missing.push(`${name} (${path})`);
    }
  }
  return missing;
}

/** Workspace directories from the root manifest's `workspaces` globs (only `dir/*` and `dir`). */
export function workspaceDirs(root, patterns) {
  const dirs = ['.'];
  for (const ws of patterns) {
    if (ws.endsWith('/*')) {
      const base = ws.slice(0, -2);
      if (!existsSync(join(root, base))) continue;
      for (const name of readdirSync(join(root, base))) dirs.push(toPosix(join(base, name)));
    } else {
      dirs.push(ws);
    }
  }
  return dirs.filter((d) => existsSync(join(root, d, 'package.json')));
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const manifests = workspaceDirs(root, rootPkg.workspaces).map((d) => ({
    path: join(d, 'package.json'),
    json: JSON.parse(readFileSync(join(root, d, 'package.json'), 'utf8')),
  }));
  const register = readFileSync(join(root, 'docs/DEPENDENCIES.md'), 'utf8');
  const missing = unregistered(manifests, registeredPackages(register));
  if (missing.length) {
    console.error(
      'Production dependencies missing from docs/DEPENDENCIES.md (NFR-MAINT-5):\n  ' +
        missing.join('\n  ') +
        '\nAdd a row: | `name` | licence | size impact | reason |',
    );
    process.exit(1);
  }
  console.log(`dependency register: ${manifests.length} manifests, all production deps listed`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
