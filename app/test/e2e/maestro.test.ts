/**
 * Keeps the Maestro flows (app/e2e, BJ-318) in step with the app. The flows themselves run only
 * nightly on an emulator (.github/workflows/e2e.yml), so this check runs on every push and
 * fails when a flow refers to:
 * - Swedish text that no longer exists in sv.ts;
 * - a testID that no screen sets;
 * - a sub-flow or script file that does not exist;
 * - a bot ACTION that bot.js does not handle.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sv, svMeta } from '@/i18n/sv';

import appJson from '../../app.json';

const ROOT = join(__dirname, '..', '..');
const E2E = join(ROOT, 'e2e');
const FLOWS = readdirSync(E2E).filter((f) => f.endsWith('.yaml'));

function strings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (node && typeof node === 'object') return Object.values(node).flatMap(strings);
  return [];
}

/**
 * Each sv.ts string (and the language's own name, `svMeta.name`, BJ-425) as a full-match
 * pattern; `{placeholder}` stands for any text. Strings that are only placeholders (e.g.
 * '{name}') would match anything, so they are left out.
 */
const TEMPLATES = [...strings(sv), svMeta.name]
  .filter((s) => /\p{L}/u.test(s.replace(/\{[a-zA-Z]+\}/gu, '')))
  .map(
    (s) =>
      new RegExp(
        '^' +
          s
            .split(/\{[a-zA-Z]+\}/u)
            .map((part) => part.replace(/[.*+?^$()|[\]\\]/gu, '\\$&'))
            .join('.+') +
          '$',
        'u',
      ),
  );

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(path);
    return /\.tsx$/u.test(e.name) && !e.name.includes('.test.') ? [path] : [];
  });
}

const TEST_IDS = new Set(
  sourceFiles(join(ROOT, 'src')).flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/testID="([^"]+)"/gu)].map((m) => m[1] ?? ''),
  ),
);

/** Names the bot gives itself or the flows type in: not app text. */
const PLAYER_NAMES = new Set(['Robot', 'Testare']);

interface Refs {
  texts: string[];
  ids: string[];
  files: string[];
  actions: string[];
}

function refs(flow: string): Refs {
  const out: Refs = { texts: [], ids: [], files: [], actions: [] };
  for (const line of flow.split('\n')) {
    const m = /^\s*-?\s*([A-Za-z]+):\s*'(.*)'\s*$/u.exec(line);
    const plain = /^\s*-?\s*([A-Za-z]+):\s*([A-Za-z][\w.-]*)\s*$/u.exec(line);
    if (m) {
      const [, key, value = ''] = m;
      if (key === 'id') out.ids.push(value);
      else if (['tapOn', 'visible', 'assertVisible', 'element', 'text'].includes(key ?? ''))
        out.texts.push(value);
    } else if (plain) {
      const [, key, value = ''] = plain;
      if (key === 'runFlow' || key === 'file') out.files.push(value);
      else if (key === 'ACTION') out.actions.push(value);
    }
  }
  return out;
}

describe('Maestro flows (BJ-318)', () => {
  it('has the critical flows: play a round via link, delete data', () => {
    expect(FLOWS).toEqual(
      expect.arrayContaining(['play-round.yaml', 'delete-data.yaml', 'onboarding.yaml']),
    );
  });

  it.each(FLOWS)('%s only uses text, testIDs, files and bot actions that exist', (name) => {
    const flow = readFileSync(join(E2E, name), 'utf8');
    expect(flow).toMatch(
      new RegExp(`^appId: ${appJson.expo.android.package.replaceAll('.', '\\.')}$`, 'mu'),
    );
    const { texts, ids, files, actions } = refs(flow);
    expect(texts.length + files.length).toBeGreaterThan(0);
    const unknownText = texts.filter(
      (t) => !PLAYER_NAMES.has(t) && !TEMPLATES.some((re) => re.test(t)),
    );
    expect(unknownText).toEqual([]);
    expect(ids.filter((id) => !TEST_IDS.has(id))).toEqual([]);
    expect(files.filter((f) => !existsSync(join(E2E, f)))).toEqual([]);
    const bot = readFileSync(join(E2E, 'bot.js'), 'utf8');
    expect(actions.filter((a) => !bot.includes(`ACTION === '${a}'`))).toEqual([]);
  });

  it('the reference check itself catches stale text, ids, files and actions', () => {
    const r = refs(
      [
        "- tapOn: 'Finns inte'",
        "    id: 'nope'",
        '- runFlow: missing.yaml',
        '      ACTION: fly',
      ].join('\n'),
    );
    expect(r).toEqual({
      texts: ['Finns inte'],
      ids: ['nope'],
      files: ['missing.yaml'],
      actions: ['fly'],
    });
    expect(TEMPLATES.some((re) => re.test('Finns inte'))).toBe(false);
    expect(TEMPLATES.some((re) => re.test('Väntar på att Robot startar…'))).toBe(true);
    expect(TEST_IDS.has('nope')).toBe(false);
  });
});
