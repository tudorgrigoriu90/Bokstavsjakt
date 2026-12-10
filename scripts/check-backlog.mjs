#!/usr/bin/env node
// Backlog integrity (PRD §20): every PRD requirement ID is traced to ≥ 1 existing story,
// dependencies exist and form a DAG, estimates ≤ 5 SP, statuses are valid.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REQ_ID = /\b(?:FR-\d{3}|NFR-[A-Z]+-\d+|LEG-\d+|CNT-\d+)\b/g;
const STATUS = /^(TODO|DONE|IN-PROGRESS(?: \(.+\))?|BLOCKED \(.+\))$/;

/** Expands "NFR-ACC-1..5" style ranges and returns the set of IDs mentioned in a text. */
export function requirementIds(text) {
  const expanded = text.replace(/\b(NFR-[A-Z]+-)(\d+)\.\.(\d+)\b/g, (_m, p, a, b) =>
    Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => `${p}${Number(a) + i}`).join(' '),
  );
  return new Set(expanded.match(REQ_ID) ?? []);
}

export function parseStories(backlog) {
  const stories = new Map();
  const blocks = backlog.split(/^### /m).slice(1);
  for (const block of blocks) {
    const key = /^(BJ-\d+) ·/.exec(block)?.[1];
    if (!key) continue;
    const field = (name) => new RegExp(`\\*\\*${name}:\\*\\* ([^\\n]*)`).exec(block)?.[1]?.trim();
    const deps = field('Depends on') ?? '';
    stories.set(key, {
      key,
      status: field('Status') ?? '',
      estimate: Number(/\*\*Estimate:\*\* (\d+) SP/.exec(block)?.[1] ?? NaN),
      deps: deps.match(/BJ-\d+/g) ?? [],
    });
  }
  return stories;
}

/** Parses "| ID | … | Stories |" rows of the traceability matrix. */
export function parseMatrix(backlog) {
  const section = backlog.split(/^## Traceability matrix/m)[1] ?? '';
  const matrix = new Map();
  for (const line of section.split(/\r?\n/)) {
    const cells = line.split('|').map((c) => c.trim());
    const id = cells[1];
    if (!id || !REQ_ID.test(id)) continue;
    REQ_ID.lastIndex = 0;
    matrix.set(id, cells.at(-2)?.match(/BJ-\d+/g) ?? []);
  }
  REQ_ID.lastIndex = 0;
  return matrix;
}

function findCycle(stories) {
  const state = new Map();
  const visit = (key, path) => {
    if (state.get(key) === 'done') return null;
    if (state.get(key) === 'active') return [...path, key];
    state.set(key, 'active');
    for (const dep of stories.get(key)?.deps ?? []) {
      const cycle = visit(dep, [...path, key]);
      if (cycle) return cycle;
    }
    state.set(key, 'done');
    return null;
  };
  for (const key of stories.keys()) {
    const cycle = visit(key, []);
    if (cycle) return cycle;
  }
  return null;
}

export function checkBacklog(prd, backlog) {
  const errors = [];
  const stories = parseStories(backlog);
  const matrix = parseMatrix(backlog);
  if (stories.size === 0) errors.push('no stories found');
  for (const id of requirementIds(prd)) {
    const keys = matrix.get(id);
    if (!keys || keys.length === 0) errors.push(`${id} is not traced to any story`);
  }
  for (const [id, keys] of matrix) {
    for (const k of keys) if (!stories.has(k)) errors.push(`matrix ${id} → unknown story ${k}`);
  }
  for (const s of stories.values()) {
    if (!STATUS.test(s.status)) errors.push(`${s.key}: invalid status "${s.status}"`);
    if (!(s.estimate >= 1 && s.estimate <= 5)) errors.push(`${s.key}: estimate must be 1–5 SP`);
    for (const d of s.deps) if (!stories.has(d)) errors.push(`${s.key}: unknown dependency ${d}`);
  }
  const cycle = findCycle(stories);
  if (cycle) errors.push(`dependency cycle: ${cycle.join(' → ')}`);
  return { errors, stories: stories.size, requirements: matrix.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('..', import.meta.url);
  const result = checkBacklog(
    readFileSync(new URL('docs/PRD.md', root), 'utf8'),
    readFileSync(new URL('docs/BACKLOG.md', root), 'utf8'),
  );
  if (result.errors.length) {
    console.error('Backlog check failed:\n  ' + result.errors.join('\n  '));
    process.exit(1);
  }
  console.log(`backlog: ${result.stories} stories, ${result.requirements} requirements traced`);
}
