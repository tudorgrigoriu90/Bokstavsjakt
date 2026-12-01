import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Reads every `*.test.ts` below `dir` (recursively) and returns path → content. */
export function readTestSources(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [p, c] of readTestSources(path)) out.set(p, c);
    } else if (entry.name.endsWith('.test.ts')) {
      out.set(path, readFileSync(path, 'utf8'));
    }
  }
  return out;
}

/**
 * NFR-MAINT-2 proxy for SQL coverage: returns the public functions that no test calls.
 * A function counts as called when some test source passes its name as a string literal
 * (`db.rpc(uid, 'create_room', …)`, `db.rpcError(uid, 'join_room', …)`).
 */
export function untestedFunctions(functions: string[], sources: Map<string, string>): string[] {
  const all = [...sources.values()].join('\n');
  return functions.filter((fn) => !all.includes(`'${fn}'`)).sort();
}
