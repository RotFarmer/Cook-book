#!/usr/bin/env python3
"""Checks the dataset against the schema plus rules the schema cannot express."""
import json, sys
import jsonschema
data = json.load(open(sys.argv[1])); schema = json.load(open(sys.argv[2]))
jsonschema.validate(data, schema)
problems = []
IMPORT_ONLY = {'banana', 'avocado', 'mango', 'pineapple', 'coconut', 'papaya'}
names = ['january','february','march','april','may','june','july','august','september','october','november','december']
for i, n in enumerate(names, 1):
    mo = data['months'][n]
    if mo['month'] != i: problems.append(f'{n}: month number {mo["month"]}')
    seen = set()
    for key in ('fruits', 'vegetables', 'tubers_and_roots'):
        for e in mo[key]:
            c = data['produce'].get(e['id'])
            if not c: problems.append(f'{n}: unknown id {e["id"]}'); continue
            if e['id'] in seen: problems.append(f'{n}: {e["id"]} listed twice')
            seen.add(e['id'])
            for f in ('english_name', 'albanian_name', 'category', 'key_regions'):
                if e[f] != c[f]: problems.append(f'{n}: {e["id"]} {f} differs from catalogue')
            if i not in c['months_available']: problems.append(f'{n}: {e["id"]} not in months_available')
for cid, c in data['produce'].items():
    if cid != c['id']: problems.append(f'{cid}: id mismatch')
    if any(w in cid for w in IMPORT_ONLY): problems.append(f'{cid}: import-only crop')
    real = [i for i, n in enumerate(names, 1) if any(e['id'] == cid for k in ('fruits','vegetables','tubers_and_roots') for e in data['months'][n][k])]
    if real != sorted(c['months_available']): problems.append(f'{cid}: months_available {c["months_available"]} vs entries {real}')
    if not real: problems.append(f'{cid}: in no month')
print('schema: valid;', 'problems:', problems if problems else 'none')
sys.exit(1 if problems else 0)
