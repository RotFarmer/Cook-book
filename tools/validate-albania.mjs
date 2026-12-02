// Checks js/data/albania.js: run `node tools/validate-albania.mjs`.
// Every month has the three groups; every entry names a known crop of the right category, with a
// valid availability type and a true/false import flag; no crop appears twice in a month; every
// crop appears in some month; and no import-only crop has crept in.
import { PRODUCE, MONTHS } from '../js/data/albania.js';

const TYPES = ['peak_harvest', 'storage', 'wild_foraged', 'early_greenhouse'];
const GROUP_OF = { fruit: 'fruits', vegetable: 'vegetables', tuber_root: 'tubers_and_roots' };
const IMPORT_ONLY = ['banana', 'avocado', 'mango', 'pineapple', 'coconut', 'papaya'];
const problems = [];
const used = new Set();

if (MONTHS.length !== 12) problems.push(`expected 12 months, found ${MONTHS.length}`);
MONTHS.forEach((mo, i) => {
  const seen = new Set();
  for (const group of ['fruits', 'vegetables', 'tubers_and_roots']) {
    if (!Array.isArray(mo[group])) { problems.push(`month ${i + 1}: missing ${group}`); continue; }
    for (const [id, type, imp, note] of mo[group]) {
      const crop = PRODUCE[id];
      if (!crop) { problems.push(`month ${i + 1}: unknown crop ${id}`); continue; }
      if (GROUP_OF[crop.category] !== group) problems.push(`month ${i + 1}: ${id} is a ${crop.category}, listed under ${group}`);
      if (!TYPES.includes(type)) problems.push(`month ${i + 1}: ${id} has availability ${type}`);
      if (typeof imp !== 'boolean') problems.push(`month ${i + 1}: ${id} import flag is not true/false`);
      if (note !== undefined && typeof note !== 'string') problems.push(`month ${i + 1}: ${id} note is not text`);
      if (seen.has(id)) problems.push(`month ${i + 1}: ${id} listed twice`);
      seen.add(id);
      used.add(id);
    }
  }
});
for (const [id, c] of Object.entries(PRODUCE)) {
  if (!used.has(id)) problems.push(`${id} is in no month`);
  if (IMPORT_ONLY.some(w => id.includes(w))) problems.push(`${id} is an import-only crop`);
  for (const f of ['english_name', 'albanian_name', 'category']) if (!c[f]) problems.push(`${id}: missing ${f}`);
  if (!Array.isArray(c.key_regions)) problems.push(`${id}: key_regions is not a list`);
}
console.log(problems.length ? 'problems:\n' + problems.join('\n') : `ok: ${Object.keys(PRODUCE).length} crops, ${MONTHS.reduce((n, m) => n + m.fruits.length + m.vegetables.length + m.tubers_and_roots.length, 0)} month entries`);
process.exit(problems.length ? 1 : 0);
