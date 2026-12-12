import {
  cleanEntries,
  decodeEntities,
  headWords,
  htmlTableRows,
  htmlText,
  xlsxSheetRows,
} from '../src/sources';
import { xlsx, zip } from './zip';

describe('HTML of official pages (BJ-439)', () => {
  it('decodes named, decimal and hexadecimal character references', () => {
    expect(decodeEntities('a&amp;b &lt;i&gt; &quot;x&quot; &apos;y&apos;&nbsp;z')).toBe(
      'a&b <i> "x" \'y\' z',
    );
    expect(decodeEntities('Gy&#337;r &#x151; &#X171; &AMP;')).toBe('Győr ő ű &');
    expect(decodeEntities('&unknown; &#0; &#x110000;')).toBe('&unknown; &#0; &#x110000;');
  });

  it('reads the visible text: no scripts, styles or tags, single spaces, NFC', () => {
    const html = '<p>Győr</p><script>var x = "<b>no</b>";</script><style>p{}</style>\n<b>Pécs</b>';
    expect(htmlText(html)).toBe('Győr Pécs');
  });

  it('reads the cells of table rows', () => {
    const html =
      '<table><tr><th>Név</th><th>Hossz</th></tr><TR class="x"><td> Duna </td><td>417&nbsp;km</td></TR></table>';
    expect(htmlTableRows(html)).toEqual([
      ['Név', 'Hossz'],
      ['Duna', '417 km'],
    ]);
  });
});

describe('Excel workbooks of statistics offices (BJ-439)', () => {
  it('reads shared strings, rich text runs, inline strings, numbers and gaps', () => {
    const book = zip({
      'xl/sharedStrings.xml':
        '<sst><si><t>Győr</t></si><si><r><t>Hajdú</t></r><r><t xml:space="preserve">-Bihar</t></r></si><si><t>A &amp; B</t></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>42</v></c></row>' +
        '<row r="2"><c r="B2" t="inlineStr"><is><t>Pécs</t></is></c><c r="AA2" s="1"/></row>' +
        '<row r="3"><c t="s"><v>2</v></c><c t="s"><v>1</v></c><c r="D3" t="s"><v>9</v></c></row></sheetData></worksheet>',
    });
    const rows = xlsxSheetRows(book, 1);
    expect(rows[0]).toEqual(['Győr', '', '42']);
    expect(rows[1]?.slice(0, 2)).toEqual(['', 'Pécs']);
    expect(rows[1]).toHaveLength(27);
    expect(rows[1]?.[26]).toBe('');
    expect(rows[2]).toEqual(['A & B', 'Hajdú-Bihar', '', '']);
  });

  it('reads stored (uncompressed) entries and workbooks without shared strings', () => {
    const book = zip({ 'xl/worksheets/sheet2.xml': '<row r="1"><c r="A1"><v>7</v></c></row>' }, 0);
    expect(xlsxSheetRows(book, 2)).toEqual([['7']]);
  });

  it('refuses what is not a workbook, a missing sheet and an unknown compression', () => {
    expect(() => xlsxSheetRows(Buffer.from('<html>error page, not a workbook</html>'), 1)).toThrow(
      'not a ZIP archive',
    );
    expect(() => xlsxSheetRows(xlsx([['a']]), 3)).toThrow('workbook has no sheet 3');
    expect(() => xlsxSheetRows(zip({ 'xl/worksheets/sheet1.xml': '<row/>' }, 12), 1)).toThrow(
      'unsupported ZIP compression 12',
    );
  });
});

describe('cleanEntries (BJ-439)', () => {
  const locale = 'hu-HU';

  it('writes entries as players do: NFC, single spaces, no trailing disambiguation', () => {
    expect(
      cleanEntries(['  Győr ', 'Tisza  (folyó)', 'Velencei-tó', 'Sopron vármegye'], {
        locale,
      }),
    ).toEqual(['Győr', 'Sopron vármegye', 'Tisza', 'Velencei-tó']);
  });

  it('drops digits, brackets, other scripts, empty, long and excluded entries', () => {
    const raw = [
      'Budapest 01. ker.',
      'a [b]',
      'Αθήνα',
      '',
      '()',
      'egy két három négy öt',
      'Tisza-árok',
      'hosszú',
    ];
    expect(cleanEntries(raw, { locale, exclude: /árok/u })).toEqual(['hosszú']);
    expect(cleanEntries(['egy két', 'egy'], { locale, maxWords: 1 })).toEqual(['egy']);
    expect(cleanEntries(['abcdef', 'abc'], { locale, maxLength: 3 })).toEqual(['abc']);
  });

  it('cuts after a comma only when asked', () => {
    expect(cleanEntries(['Viby, Sollentuna'], { locale })).toEqual([]);
    expect(cleanEntries(['Viby, Sollentuna'], { locale, stripComma: true })).toEqual(['Viby']);
  });

  it('keeps the first spelling of entries that differ only in case, sorted in the locale', () => {
    expect(cleanEntries(['zebra', 'Alma', 'alma', 'cukor', 'csiga', 'Ödön'], { locale })).toEqual([
      'Alma',
      'cukor',
      'csiga',
      'Ödön',
      'zebra',
    ]);
  });

  it('keeps entries of another script when told so', () => {
    expect(cleanEntries(['Αθήνα', 'Athens'], { locale: 'el-GR', script: 'Greek' })).toEqual([
      'Αθήνα',
    ]);
  });
});

describe('headWords (BJ-439)', () => {
  it('keeps the last word of names when enough different names end in it', () => {
    const names = [
      'Szürke farkas',
      'Etióp farkas',
      'Vörös farkas',
      'vörös farkas',
      'Barna medve',
      'Fehér gólya',
      'Fekete gólya',
      'Kis gólya',
      'Kutya',
      'Gyöngybagoly-félék',
      'Bagoly-félék Kis-félék',
      'Ázsiai X',
      'Afrikai X',
      'Amerikai X',
    ];
    expect(headWords(names, { min: 3, locale: 'hu-HU', skip: ['félék'] })).toEqual([
      'farkas',
      'gólya',
    ]);
    expect(headWords(names, { min: 1, locale: 'hu-HU' })).toEqual([
      'farkas',
      'gólya',
      'kis-félék',
      'medve',
    ]);
  });
});
