import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSeedList } from '../src/bundle';
import {
  SOURCE_IMPORTS,
  cachedDownloader,
  importMeta,
  renderImportList,
  runImport,
  type BytesFetch,
  type Downloader,
  type SourceImportList,
} from '../src/source-imports';

type Answer = Awaited<ReturnType<BytesFetch>>;

const answer = (status: number, body = '', retryAfter: string | null = null): Answer => ({
  ok: status >= 200 && status < 300,
  status,
  arrayBuffer: async () => new Uint8Array(Buffer.from(body)).buffer,
  headers: { get: (name: string) => (name === 'Retry-After' ? retryAfter : null) },
});

/** A fetch that plays back answers in order and records the URLs and headers it saw. */
function scripted(...answers: (Answer | Error | string)[]) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl: BytesFetch = async (url, init) => {
    calls.push({ url, headers: init.headers });
    const next = answers.shift();
    if (next === undefined) throw new Error('no more answers');
    if (next instanceof Error) throw next;
    if (typeof next === 'string') throw next; // a thrown non-Error value
    return next;
  };
  return { fetchImpl, calls };
}

let dir: string;
const waits: number[] = [];
const sleep = async (ms: number): Promise<void> => {
  waits.push(ms);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'imports-'));
  waits.length = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the source cache (BJ-439)', () => {
  it('downloads once with a generic client name, then reads the cache and records the date', async () => {
    const { fetchImpl, calls } = scripted(answer(200, 'file body'));
    const cache = join(dir, 'hu');
    const first = cachedDownloader({ dir: cache, fetchImpl, today: '2026-12-12', sleep });
    expect(first.latest()).toBeNull();
    expect((await first.get('https://example.org/a.xlsx')).toString()).toBe('file body');
    expect((await first.get('https://example.org/a.xlsx')).toString()).toBe('file body');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers['User-Agent']).toMatch(/^Bokstavsjakt-content-pipeline\//);
    expect(first.latest()).toBe('2026-12-12');
    expect(waits).toEqual([1000]); // the polite pause before a download

    // A later run reads the index: no request, and the date of the download.
    const later = cachedDownloader({ dir: cache, fetchImpl, today: '2027-01-01', sleep });
    expect((await later.get('https://example.org/a.xlsx')).toString()).toBe('file body');
    expect(later.latest()).toBe('2026-12-12');
    expect(calls).toHaveLength(1);
  });

  it('keeps the latest date of the files read', async () => {
    const cache = join(dir, 'hu');
    mkdirSync(cache);
    writeFileSync(join(cache, 'old.bin'), 'old');
    writeFileSync(join(cache, 'new.bin'), 'new');
    writeFileSync(
      join(cache, 'index.json'),
      JSON.stringify({
        'https://x/new': { file: 'new.bin', retrieved: '2026-12-11' },
        'https://x/old': { file: 'old.bin', retrieved: '2026-01-01' },
        'https://x/gone': { file: 'gone.bin', retrieved: '2025-01-01' },
      }),
    );
    const { fetchImpl, calls } = scripted(answer(200, 'again'));
    const d = cachedDownloader({ dir: cache, fetchImpl, today: '2026-12-12', sleep });
    await d.get('https://x/new');
    await d.get('https://x/old');
    expect(d.latest()).toBe('2026-12-11');
    // A cached file that is gone is downloaded again.
    expect((await d.get('https://x/gone')).toString()).toBe('again');
    expect(calls).toHaveLength(1);
    expect(d.latest()).toBe('2026-12-12');
  });

  it('retries busy answers and network errors with back-off, honouring Retry-After', async () => {
    const { fetchImpl, calls } = scripted(
      answer(429, '', '7'),
      answer(503),
      new Error('socket hang up'),
      answer(200, 'ok'),
    );
    const d = cachedDownloader({ dir, fetchImpl, today: '2026-12-12', sleep, delayMs: 0 });
    expect((await d.get('https://x/busy')).toString()).toBe('ok');
    expect(calls).toHaveLength(4);
    expect(waits).toEqual([0, 7000, 0, 10_000, 0, 20_000, 0]);
  });

  it('retries an answer that is not what was asked for, and never caches it', async () => {
    const { fetchImpl } = scripted(answer(200, 'rate limited'), answer(200, '{"ok":1}'));
    const d = cachedDownloader({ dir, fetchImpl, today: '2026-12-12', sleep });
    const json = (b: Buffer): boolean => b.toString().startsWith('{');
    expect((await d.get('https://x/api', json)).toString()).toBe('{"ok":1}');

    const bad = scripted(answer(200, 'nope'), answer(200, 'nope'));
    const d2 = cachedDownloader({
      dir: join(dir, 'b'),
      fetchImpl: bad.fetchImpl,
      today: '2026-12-12',
      sleep,
      attempts: 2,
    });
    await expect(d2.get('https://x/api', json)).rejects.toThrow(
      'https://x/api: the answer is not what was asked for',
    );
    expect(existsSync(join(dir, 'b', 'index.json'))).toBe(false);
  });

  it('fails at once on other HTTP errors and after the last attempt on busy ones', async () => {
    const notFound = scripted(answer(404));
    const d = cachedDownloader({ dir, fetchImpl: notFound.fetchImpl, today: 'x', sleep });
    await expect(d.get('https://x/missing')).rejects.toThrow('https://x/missing: HTTP 404');
    expect(notFound.calls).toHaveLength(1);

    // An answer without headers is retried after the default wait.
    const bare: Answer = { ok: false, status: 502, arrayBuffer: answer(502).arrayBuffer };
    const busy = scripted(bare, answer(504), 'down');
    const d2 = cachedDownloader({ dir, fetchImpl: busy.fetchImpl, today: 'x', sleep, attempts: 3 });
    await expect(d2.get('https://x/busy')).rejects.toThrow('https://x/busy:');
    expect(waits.filter((ms) => ms > 1000)).toEqual([5000, 10_000]);
  });

  it('waits for real when no sleep is given', async () => {
    const { fetchImpl } = scripted(answer(200, 'x'));
    const d = cachedDownloader({ dir, fetchImpl, today: '2026-12-12', delayMs: 0 });
    expect((await d.get('https://x/now')).toString()).toBe('x');
  });
});

describe('imported seed lists (BJ-439)', () => {
  const imp: SourceImportList = {
    lang: 'hu',
    list: 'proba',
    about: 'Próba',
    source: 'A test source',
    licence: 'CC-BY-4.0',
    url: 'https://example.org/data',
    story: 'BJ-439',
    load: async () => ['Győr', 'Pécs'],
  };

  it('are the imports of the country modules', () => {
    expect(SOURCE_IMPORTS.length).toBeGreaterThan(0);
    expect(new Set(SOURCE_IMPORTS.map((l) => `${l.lang}/${l.list}`)).size).toBe(
      SOURCE_IMPORTS.length,
    );
  });

  it('have a header with the source, licence, date and command, then the entries', () => {
    const text = renderImportList(imp, ['Győr'], '2026-12-11');
    expect(text).toBe(
      '# Próba. Source: A test source; licence CC-BY-4.0; retrieved 2026-12-11 (BJ-439).\n' +
        '# Generated by `npm run source-import -w @bokstavsjakt/pipeline -- hu/proba` from https://example.org/data.\n' +
        'Győr\n',
    );
    expect(parseSeedList(text)).toEqual(['Győr']);
    expect(renderImportList({ ...imp, url: null }, ['x'], 'd')).toContain('-- hu/proba`.\n');
    expect(importMeta(imp, '2026-12-11')).toEqual({
      source: 'A test source',
      licence: 'CC-BY-4.0',
      url: 'https://example.org/data',
      retrieved: '2026-12-11',
    });
  });

  const fixedDownloader = (latest: string | null): Downloader => ({
    get: async () => Buffer.from(''),
    latest: () => latest,
  });

  it('carry the latest date of the files and seed lists they were made from', async () => {
    mkdirSync(join(dir, 'hu'));
    writeFileSync(join(dir, 'hu', 'sources.json'), JSON.stringify({ retrieved: '2026-01-01' }));
    writeFileSync(join(dir, 'hu', 'a.txt'), '# head\nfarkas\n');
    writeFileSync(join(dir, 'hu', 'b.txt'), 'medve\n');
    writeFileSync(join(dir, 'hu', 'b.meta.json'), JSON.stringify({ retrieved: '2026-12-11' }));
    const derived: SourceImportList = {
      ...imp,
      load: async (ctx) => [...ctx.seed('a'), ...ctx.seed('b')],
    };
    const out = await runImport(derived, fixedDownloader(null), dir);
    expect(out.entries).toBe(2);
    expect(out.meta['retrieved']).toBe('2026-12-11');
    expect(parseSeedList(out.text)).toEqual(['farkas', 'medve']);

    const downloaded = await runImport(imp, fixedDownloader('2026-12-12'), dir);
    expect(downloaded.meta['retrieved']).toBe('2026-12-12');
    expect(readFileSync(join(dir, 'hu', 'a.txt'), 'utf8')).toContain('farkas');
  });

  it('refuse an import that finds nothing or reads no source', async () => {
    await expect(
      runImport({ ...imp, load: async () => [] }, fixedDownloader('2026-12-12'), dir),
    ).rejects.toThrow('hu/proba: the sources gave no entries');
    await expect(runImport(imp, fixedDownloader(null), dir)).rejects.toThrow(
      'hu/proba: read no source',
    );
  });
});
