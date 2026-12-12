# Extracts Greek labels from the EU Vocabularies authority tables (Publications Office, CC BY 4.0):
#   raw/eu-vocabularies/countries-skos.rdf -> lists/_intermediate/eu-countries.tsv
#   raw/eu-vocabularies/places-skos.rdf    -> lists/_intermediate/eu-places.tsv
# Usage: python -I scripts/euvoc-extract.py <elDir>
import sys, collections
import xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
root_dir = sys.argv[1]
NS = {'rdf': 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', 'skos': 'http://www.w3.org/2004/02/skos/core#', 'at': 'http://publications.europa.eu/ontology/authority/'}
LANG = '{http://www.w3.org/XML/1998/namespace}lang'; ABOUT = '{%s}about' % NS['rdf']; RES = '{%s}resource' % NS['rdf']; DEPR = '{%s}deprecated' % NS['at']

root = ET.parse(root_dir + '/raw/eu-vocabularies/countries-skos.rdf').getroot()
schemes = {}
for cs in root.findall('skos:ConceptScheme', NS):
    schemes[cs.get(ABOUT).rsplit('/', 1)[-1]] = next((e.text for e in cs.findall('skos:prefLabel', NS) if e.get(LANG) == 'en'), '')
rows = []; stat = collections.Counter()
for c in root.findall('skos:Concept', NS):
    code = c.get(ABOUT).rsplit('/', 1)[-1]
    dep = c.get(DEPR) == 'true' or any((e.text or '').strip() == 'true' for e in c.findall('at:deprecated', NS))
    el = [e.text for e in c.findall('skos:prefLabel', NS) if e.get(LANG) == 'el']
    en = [e.text for e in c.findall('skos:prefLabel', NS) if e.get(LANG) == 'en']
    alt = [e.text for e in c.findall('skos:altLabel', NS) if e.get(LANG) == 'el']
    sch = sorted(s.get(RES).rsplit('/', 1)[-1] for s in c.findall('skos:inScheme', NS) if s.get(RES).rsplit('/', 1)[-1].isdigit())
    stat['concepts'] += 1; stat['deprecated'] += dep; stat['with el prefLabel'] += bool(el)
    rows.append((code, 'deprecated' if dep else 'current', ','.join(sch), (el or [''])[0], (en or [''])[0], ' | '.join(alt)))
with open(root_dir + '/lists/_intermediate/eu-countries.tsv', 'w', encoding='utf-8', newline='\n') as f:
    f.write('code\tstatus\tschemes\tel\ten\tel_alt\n')
    for r in sorted(rows): f.write('\t'.join(r) + '\n')
print('countries:', dict(stat)); print('schemes:', schemes)
print('current per scheme:', collections.Counter(s for r in rows if r[1] == 'current' for s in r[2].split(',') if s))

root = ET.parse(root_dir + '/raw/eu-vocabularies/places-skos.rdf').getroot()
rows = []; stat = collections.Counter()
for c in root.findall('skos:Concept', NS):
    code = c.get(ABOUT).rsplit('/', 1)[-1]
    dep = c.get(DEPR) == 'true' or any((e.text or '').strip() == 'true' for e in c.findall('at:deprecated', NS))
    el = [e.text for e in c.findall('skos:prefLabel', NS) if e.get(LANG) == 'el']
    en = [e.text for e in c.findall('skos:prefLabel', NS) if e.get(LANG) == 'en']
    stat['concepts'] += 1; stat['deprecated'] += dep; stat['with el prefLabel'] += bool(el)
    if el: rows.append((code, 'deprecated' if dep else 'current', el[0], (en or [''])[0]))
with open(root_dir + '/lists/_intermediate/eu-places.tsv', 'w', encoding='utf-8', newline='\n') as f:
    f.write('code\tstatus\tel\ten\n')
    for r in sorted(rows): f.write('\t'.join(r) + '\n')
print('places:', dict(stat), 'by country prefix top:', collections.Counter(r[0][:3] for r in rows).most_common(12))
