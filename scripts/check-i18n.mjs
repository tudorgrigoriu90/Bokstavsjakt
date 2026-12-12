#!/usr/bin/env node
// FR-160: no hard-coded user-visible strings in the app. Every visible text must come from the
// i18n files. Parses app TSX with the TypeScript compiler and flags:
//   * JSX text containing letters, e.g. <Text>Hej</Text>
//   * string literals in user-facing props (title, label, placeholder, accessibilityLabel, …)
// Escape hatch for non-copy (e.g. a brand glyph): `// i18n-ignore` on the line.
// FR-162 (BJ-425): every app language file `app/src/i18n/<code>.ts` has exactly the keys of
// `sv.ts`, keeps each `{placeholder}` and has no empty text. The files are found by name, so a
// new language is checked without a change here.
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

const I18N_DIR = 'app/src/i18n';
/** The language whose file defines the keys (the `Dictionary` type is derived from it). */
const SOURCE = 'sv';

/** The object literal behind `as const`, `satisfies X`, `<X>` or parentheses. */
function unwrap(node) {
  let n = node;
  while (
    n &&
    (ts.isAsExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isParenthesizedExpression(n) ||
      ts.isTypeAssertionExpression(n))
  ) {
    n = n.expression;
  }
  return n;
}

/**
 * The texts of a language file as dotted key → text, read from `export const <code> = { … }`
 * without running the file. Anything that is not a plain string or a nested object of plain
 * strings is a problem, because it could not be compared.
 * @param {string} file e.g. "app/src/i18n/pl.ts" (the code is the file name)
 * @param {string} text
 * @returns {{ leaves: Map<string, string>, problems: string[] }}
 */
export function dictionaryLeaves(file, text) {
  const code = /([^/\\]+)\.ts$/.exec(file)?.[1] ?? '';
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const leaves = new Map();
  const problems = [];
  const at = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const walkObject = (object, prefix) => {
    for (const property of object.properties) {
      const name =
        ts.isPropertyAssignment(property) &&
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
          ? property.name.text
          : null;
      if (name === null) {
        problems.push(
          `${file}:${at(property)}  "${prefix}": only "key: 'text'" and "key: { … }" entries can be checked`,
        );
        continue;
      }
      const key = prefix ? `${prefix}.${name}` : name;
      const value = unwrap(property.initializer);
      if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
        leaves.set(key, value.text);
      } else if (ts.isObjectLiteralExpression(value)) walkObject(value, key);
      else {
        problems.push(
          `${file}:${at(property)}  "${key}" must be a plain string or an object of strings`,
        );
      }
    }
  };
  const declaration = sf.statements
    .filter(
      (s) =>
        ts.isVariableStatement(s) &&
        s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
    )
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => ts.isIdentifier(d.name) && d.name.text === code);
  const object = unwrap(declaration?.initializer);
  if (!object || !ts.isObjectLiteralExpression(object)) {
    return { leaves, problems: [`${file}: no "export const ${code} = { … }"`] };
  }
  walkObject(object, '');
  return { leaves, problems };
}

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => `{${m[1]}}`).sort();

/**
 * Compares every language with Swedish: the same keys, the same placeholders, no empty text.
 * @param {Record<string, string>} sources language code → text of `<code>.ts`
 * @returns {string[]} problems, by language code
 */
export function checkDictionaries(sources) {
  const file = (code) => `${I18N_DIR}/${code}.ts`;
  if (sources[SOURCE] === undefined) return [`${file(SOURCE)} is missing`];
  const source = dictionaryLeaves(file(SOURCE), sources[SOURCE]);
  const problems = [...source.problems];
  for (const [key, text] of source.leaves) {
    if (text.trim() === '') problems.push(`${file(SOURCE)}: "${key}" is empty`);
  }
  for (const code of Object.keys(sources).sort()) {
    if (code === SOURCE) continue;
    const { leaves, problems: unreadable } = dictionaryLeaves(file(code), sources[code]);
    problems.push(...unreadable);
    if (unreadable.length > 0) continue;
    for (const [key, text] of source.leaves) {
      const own = leaves.get(key);
      const [want, has] = [placeholders(text).join(', '), placeholders(own ?? '').join(', ')];
      if (own === undefined) problems.push(`${file(code)}: missing key "${key}"`);
      else if (want !== has) {
        problems.push(
          `${file(code)}: "${key}" must keep the placeholders ${want || 'none'} of ${SOURCE}.ts (has ${has || 'none'})`,
        );
      } else if (own.trim() === '') problems.push(`${file(code)}: "${key}" is empty`);
    }
    for (const key of leaves.keys()) {
      if (!source.leaves.has(key)) {
        problems.push(`${file(code)}: unknown key "${key}" (not in ${SOURCE}.ts)`);
      }
    }
  }
  return problems;
}

/**
 * Checks every `<two letters>.ts` in the app's i18n directory.
 * @param {string} dir path of app/src/i18n
 * @returns {{ languages: string[], problems: string[] }}
 */
export function checkAppLanguages(dir) {
  const languages = existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => /^[a-z]{2}\.ts$/.test(name))
        .map((name) => name.slice(0, 2))
        .sort()
    : [];
  const sources = Object.fromEntries(
    languages.map((code) => [code, readFileSync(join(dir, `${code}.ts`), 'utf8')]),
  );
  return { languages, problems: checkDictionaries(sources) };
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
  const app = checkAppLanguages(I18N_DIR);
  if (app.problems.length) {
    console.error(
      'App text files differ from sv.ts (FR-162), fix the language file:\n' +
        app.problems.join('\n'),
    );
    process.exit(1);
  }
  console.log(
    `i18n check: ${files.length} TSX files clean; ${app.languages.join(', ')} have the same keys and placeholders`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
