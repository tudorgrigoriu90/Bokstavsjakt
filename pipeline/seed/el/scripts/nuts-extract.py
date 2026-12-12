# Greek rows of Eurostat's NUTS 2024 classification -> lists/_intermediate/nuts-el.tsv (code, level, label)
# Usage: python -I scripts/nuts-extract.py <elDir>
import sys, openpyxl
root = sys.argv[1]
wb = openpyxl.load_workbook(root + '/raw/eurostat/NUTS2021-NUTS2024.xlsx', read_only=True)
ws = wb['NUTS2024']
rows = [(r[1], r[3], r[2]) for r in ws.iter_rows(values_only=True) if r[0] == 'EL' and 'Extra-Regio' not in str(r[2])]
with open(root + '/lists/_intermediate/nuts-el.tsv', 'w', encoding='utf-8', newline='\n') as f:
    f.write('code\tlevel\tlabel\n')
    for c, l, n in rows: f.write(f'{c}\t{l}\t{n}\n')
print(len(rows), 'rows')
