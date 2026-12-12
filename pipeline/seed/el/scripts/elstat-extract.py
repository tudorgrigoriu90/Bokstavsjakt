# Extracts the settlement rows from the two ELSTAT files into one TSV (no cleaning of names):
#   raw/elstat/mitroo_oikismon_2026.xls  (Μητρώο Δήμων, Κοινοτήτων & Οικισμών, updated to 31/12/2025)
#   raw/elstat/MON_PLI_DHM_OIKISN_2021.xlsx (2021 census, permanent population per settlement)
# Output: lists/_intermediate/elstat-oikismoi.tsv  code, name, article, latin, population2021
# and     lists/_intermediate/elstat-units.tsv     level, code, name (regions, regional units, municipalities ...)
# Usage: python -I scripts/elstat-extract.py <elDir>
import sys, unicodedata
root = sys.argv[1]
sys.path.insert(0, root + '/scripts/vendor')  # xlrd 2.0.1 (BSD), installed with pip --target
import xlrd, openpyxl
sys.stdout.reconfigure(encoding='utf-8')

pop = {}
wb = openpyxl.load_workbook(root + '/raw/elstat/MON_PLI_DHM_OIKISN_2021.xlsx', read_only=True)
ws = wb.worksheets[0]
census_rows = 0
for i, row in enumerate(ws.iter_rows(values_only=True)):
    if i == 0 or row[1] != 8: continue
    census_rows += 1
    pop[str(row[4]).strip()] = (str(row[5]).strip(), int(row[6] or 0))

book = xlrd.open_workbook(root + '/raw/elstat/mitroo_oikismon_2026.xls')
latin = {}
sh = book.sheet_by_name('όλα τα επίπεδα')
units = []
for r in range(3, sh.nrows):
    lvl, nuts, code, name, eu, lat = sh.row_values(r)
    if lvl == 8.0: latin[str(code).strip()] = str(lat).strip()
    elif lvl in (1.0, 2.0, 3.0, 4.0, 5.0, 6.0): units.append((int(lvl), str(code).strip() or str(nuts).strip(), str(name).strip(), str(lat).strip()))
sh = book.sheet_by_name('Οικισμοί')
out = []
for r in range(4, sh.nrows):
    code, upper, lower, kcode, kname = sh.row_values(r)
    code = str(code).strip(); lower = unicodedata.normalize('NFC', str(lower)).strip()
    if not code: continue
    name, _, article = lower.rpartition(',')
    if not name: name, article = lower, ''
    out.append((code, name.strip(), article.strip(), latin.get(code, ''), pop.get(code, ('', ''))[1]))
with open(root + '/lists/_intermediate/elstat-oikismoi.tsv', 'w', encoding='utf-8', newline='\n') as f:
    f.write('code\tname\tarticle\tlatin\tpopulation2021\n')
    for row in out: f.write('\t'.join(str(x) for x in row) + '\n')
with open(root + '/lists/_intermediate/elstat-units.tsv', 'w', encoding='utf-8', newline='\n') as f:
    f.write('level\tcode\tname\tlatin\n')
    for row in units: f.write('\t'.join(str(x) for x in row) + '\n')
reg = {c for c, *_ in out}
print('registry settlements:', len(out), '| census 2021 settlement rows:', census_rows, '| census codes missing from registry:', len(set(pop) - reg), '| registry codes without census row:', len(reg - set(pop)))
print('name differs registry vs census for same code:', sum(1 for c, n, a, l, p in out if c in pop and pop[c][0] != (n + ',' + a)))
import collections
print('articles:', collections.Counter(a for _, _, a, _, _ in out).most_common())
print('units per level:', collections.Counter(l for l, *_ in units))
