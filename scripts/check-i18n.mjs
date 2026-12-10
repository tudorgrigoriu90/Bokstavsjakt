#!/usr/bin/env node
// FR-160: no hard-coded user-visible strings in the app. Every visible text must come from the
// i18n files. Parses app TSX with the TypeScript compiler and flags:
//   * JSX text containing letters, e.g. <Text>Hej</Text>
//   * string literals in user-facing props (title, label, placeholder, accessibilityLabel, …)
// Escape hatch for non-copy (e.g. a brand glyph): `// i18n-ignore` on the line.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { toPosix } from './lib/paths.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOTS = ['app/app', 'app/src'];
const PROPS = new Set([
  'title',
  'label',
  'placeholder',
  'accessibilityLabel',
  'accessibilityHint',
  'alt',
  'message',
  'headerTitle',
  'subtitle',
  'description',
]);
const LETTER = /\p{L}/u;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) out.push(toPosix(p));
  }
  return out;
}

/** Returns "file:line  what" problems for one TSX source. */
export function findHardcoded(file, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const report = (node, what) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    if ((lines[line] ?? '').includes('i18n-ignore')) return;
    problems.push(`${file}:${line + 1}  ${what}`);
  };
  const visit = (node) => {
    if (ts.isJsxText(node) && LETTER.test(node.getText(sf))) {
      report(node, `JSX text "${node.getText(sf).trim().slice(0, 40)}"`);
    }
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sf);
      let init = node.initializer;
      if (ts.isJsxExpression(init) && init.expression) init = init.expression;
      if (
        PROPS.has(name) &&
        (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) &&
        LETTER.test(init.text)
      ) {
        report(node, `${name}="${init.text.slice(0, 40)}"`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return problems;
}

function main() {
  const files = ROOTS.flatMap((r) => walk(r));
  const problems = files.flatMap((f) => findHardcoded(f, readFileSync(f, 'utf8')));
  if (problems.length) {
    console.error(
      'Hard-coded UI strings found (FR-160), move them to i18n:\n' + problems.join('\n'),
    );
    process.exit(1);
  }
  console.log(`i18n check: ${files.length} TSX files clean`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
