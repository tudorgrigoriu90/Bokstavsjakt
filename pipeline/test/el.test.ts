// Greece (BJ-435): the country module, its recorded queries and its seed lists.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList, pipelineCountry } from '../src/bundle';
import { namesFromCounts } from '../src/names';
import { WD_LISTS, renderWdList } from '../src/wdlists';
import { WIKT_LISTS } from '../src/wiktionary';

const country = pipelineCountry('el');
const seed = (file: string): string =>
  readFileSync(join(__dirname, '..', 'seed', 'el', file), 'utf8');
const list = (name: string): string[] => parseSeedList(seed(`${name}.txt`));
const wd = (name: string) => {
  const found = WD_LISTS.find((l) => l.lang === 'el' && l.list === name);
  if (!found) throw new Error(`no list ${name}`);
  return found;
};

describe('Greece in the pipeline', () => {
  it('writes names in Greek script and ships the original spellings for bots', () => {
    expect(country.nameScript).toBe('Greek');
    expect(country.labelScript).toBe('Greek');
    expect(country.displayForms).toBe(true);
  });

  it('records queries for places of Greece (Q41) with Greek labels, and taxa from the Greek Wikipedia', () => {
    expect(wd('wd-oikismoi').query).toContain('wdt:P17 wd:Q41');
    expect(wd('wd-oikismoi').query).toContain('LANG(?label) = "el"');
    expect(wd('wd-nera-ellada').query).toContain('wd:Q41');
    expect(wd('wd-protevouses').query).toContain('wdt:P36');
    expect(wd('wd-poulia').taxa).toBe(true);
    expect(wd('wd-poulia').query).toContain('<https://el.wikipedia.org/>');
    expect(wd('wd-poulia').query).toContain('wd:Q5113');
    // Cyprus is not a market in this epic (coordinator decision 9).
    for (const l of WD_LISTS.filter((x) => x.lang === 'el')) expect(l.query).not.toContain('Q229');
  });

  it('drops Latin-script labels and administrative units from a recorded list', () => {
    const text = renderWdList(
      wd('wd-oikismoi'),
      [
        'Αθήνα',
        'Δημοτική Κοινότητα Άρτας',
        'Τοπική Κοινότητα Βελβεντού',
        'Κοινότητα',
        'Walcourt',
        'Aθήνα',
        'Λίμνη Πρεσπών',
      ],
      '2026-12-12',
    );
    expect(parseSeedList(text)).toEqual(['Αθήνα', 'Λίμνη Πρεσπών', 'Πρεσπών']);
  });

  it('keeps first names written in Greek with at least 3 bearers', () => {
    const names = namesFromCounts(seed('onomata-wikidata.counts.tsv'), 3, 'Greek');
    expect(names).toEqual(list('onomata-wikidata'));
    for (const name of ['Γιώργος', 'Γεώργιος', 'Μαρία', 'Ελένη', 'Κωνσταντίνος', 'Αικατερίνη']) {
      expect(names).toContain(name);
    }
    expect(names.filter((n) => /\p{Script=Latin}/u.test(n))).toEqual([]);
  });

  it('records Greek Wiktionary topic categories for everyday words', () => {
    const el = WIKT_LISTS.filter((l) => l.lang === 'el');
    expect(el.map((l) => l.list)).toContain('wikt-trofima');
    for (const l of el) expect(l.category).toMatch(/^Κατηγορία:.+ \(νέα ελληνικά\)$/);
  });

  it.each([
    ['elstat-oikismoi-200', ['Αθήναι', 'Πειραιεύς', 'Κομοτηνή']],
    ['elstat-oikismoi-dimotika', ['Αθήνα', 'Πειραιάς']],
    ['eu-chores', ['Ελλάδα', 'Γαλλία', 'Ηνωμένο Βασίλειο']],
    ['nuts-nomoi', ['Αιτωλοακαρνανία', 'Χαλκιδική']],
  ])('%s has the official names it should', (name, words) => {
    const entries = list(name);
    for (const w of words) expect(entries).toContain(w);
    expect(new Set(entries).size).toBe(entries.length);
    expect(entries.filter((e) => /\p{Script=Latin}/u.test(e))).toEqual([]);
  });

  it('has occupations from ESCO with feminine forms', () => {
    const jobs = list('esco-epaggelmata');
    expect(jobs.length).toBeGreaterThan(9000);
    expect(jobs).toContain('κομμώτρια');
  });
});
