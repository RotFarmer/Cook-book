// Albania: pick a month and see everything in season from Albanian soil that month: fruits,
// vegetables, and tubers and roots, each marked fresh, greenhouse, wild or stored, and flagged
// when shops often add imports. The data is in js/data/albania.js.

import { h, icon, sheet } from '../util.js';
import { PRODUCE, MONTHS } from '../data/albania.js';

const MONTH_DATES = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1));
const LONG = new Intl.DateTimeFormat(undefined, { month: 'long' });
const SHORT = new Intl.DateTimeFormat(undefined, { month: 'short' });
const monthName = m => LONG.format(MONTH_DATES[m - 1]);
const monthShort = m => SHORT.format(MONTH_DATES[m - 1]);

const GROUPS = [
  ['fruits', 'Fruits'],
  ['vegetables', 'Vegetables'],
  ['tubers_and_roots', 'Tubers and roots'],
];

// How each kind of availability is named and drawn; listed in the order items are shown.
export const AVAILABILITY = {
  peak_harvest: { key: 'fresh', label: 'Fresh', long: 'Fresh harvest' },
  early_greenhouse: { key: 'glass', label: 'Greenhouse', long: 'From greenhouses' },
  wild_foraged: { key: 'wild', label: 'Wild', long: 'Gathered wild' },
  storage: { key: 'stored', label: 'Stored', long: 'From storage' },
};
const ORDER = Object.keys(AVAILABILITY);
const CATEGORY = { fruit: 'Fruit', vegetable: 'Vegetable', tuber_root: 'Tuber or root' };

const PREF_IMPORTS = 'primal-cookbook-ui:albania-hide-imports';
let picked = null; // the month the viewer chose, 1-12; until then, the current month
let month = new Date().getMonth() + 1; // the month being shown
let kind = 'all'; // 'all' or one of the availability types
let hideImported = false;
try {
  hideImported = localStorage.getItem(PREF_IMPORTS) === '1';
} catch { /* a remembered choice is only a convenience */ }

/** A month's entries for one group, in the full shape: {id, english_name, …, note}. */
export function entries(m, group) {
  return MONTHS[m - 1][group].map(([id, availability_type, import_overlap_warning, note]) => ({
    id, ...PRODUCE[id], availability_type, import_overlap_warning, ...(note ? { note } : {}),
  }));
}

/** For one crop: its availability type in each month (null when not in season), and its import months. */
function year(id) {
  const types = [];
  const imports = [];
  for (let m = 1; m <= 12; m++) {
    let found = null;
    for (const [group] of GROUPS) {
      const row = MONTHS[m - 1][group].find(r => r[0] === id);
      if (row) found = row;
    }
    types.push(found ? found[1] : null);
    if (found && found[2]) imports.push(m);
  }
  return { types, imports };
}

/** "September to November", "July and August", "October", or a list for gaps; wraps over the new year. */
export function monthRange(months) {
  const ms = [...new Set(months)].sort((a, b) => a - b);
  if (!ms.length) return '';
  const runs = [];
  for (const m of ms) {
    const last = runs[runs.length - 1];
    if (last && m === last[last.length - 1] + 1) last.push(m);
    else runs.push([m]);
  }
  if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1].at(-1) === 12) runs[0] = [...runs.pop(), ...runs[0]];
  if (runs.length === 1 && runs[0].length === 12) return 'all year';
  const say = r => (r.length === 1 ? monthName(r[0]) : r.length === 2 ? `${monthName(r[0])} and ${monthName(r[1])}` : `${monthName(r[0])} to ${monthName(r.at(-1))}`);
  const parts = runs.map(say);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

const badge = type => h('span', { class: 'avail ' + AVAILABILITY[type].key }, AVAILABILITY[type].label);

// Twelve cells, January to December, each drawn by that month's availability.
function yearStrip(types, current) {
  return h('span', { class: 'ystrip', 'aria-hidden': 'true' }, types.map((t, i) => h('span', {
    class: 'yc' + (t ? ' ' + AVAILABILITY[t].key : '') + (i + 1 === current ? ' sel' : ''),
  }, monthShort(i + 1).charAt(0).toUpperCase())));
}

function open(item) {
  const { types, imports } = year(item.id);
  const byType = ORDER.map(t => [t, types.map((x, i) => (x === t ? i + 1 : 0)).filter(Boolean)]).filter(([, ms]) => ms.length);
  const wildOnly = types.every(t => t === null || t === 'wild_foraged');
  sheet({
    title: item.english_name,
    content: [
      h('p', { class: 'quiet' }, h('span', { lang: 'sq' }, item.albanian_name), ` · ${CATEGORY[item.category]}`),
      h('section', { class: 'recipe-part' },
        h('h3', null, `In ${monthName(month)}`),
        h('div', { class: 'chips' }, badge(item.availability_type)),
        item.note && h('p', null, item.note.charAt(0).toUpperCase() + item.note.slice(1) + '.'),
        item.import_overlap_warning && h('p', { class: 'hint warn' }, icon('alert', 16), 'Shops often add imported stock this month, so check the label.')),
      h('section', { class: 'recipe-part' },
        h('h3', null, 'Through the year'),
        yearStrip(types, month),
        h('div', { class: 'chips legend' }, ORDER.map(badge)),
        ...byType.map(([t, ms]) => h('p', null, h('strong', null, AVAILABILITY[t].long + ': '), monthRange(ms))),
        imports.length > 0 && h('p', { class: 'hint' }, 'Often imported too: ' + monthRange(imports) + '.')),
      h('section', { class: 'recipe-part' },
        h('h3', null, wildOnly ? 'Where to find it in Albania' : 'Where it grows in Albania'),
        h('p', null, item.key_regions.length ? item.key_regions.join(', ')
          : wildOnly ? 'Gathered wild; no particular region recorded.' : 'No particular region recorded.')),
    ],
  });
}

// Redraws replace every control, so the one just used gets focus back (keyboard and screen readers).
let refocus = null;
function redraw(ctx, key) {
  refocus = key;
  ctx.refresh();
}

export function render(root, ctx) {
  const now = new Date().getMonth() + 1;
  month = picked ?? now;
  const all = GROUPS.flatMap(([g]) => entries(month, g));
  const countOf = t => all.filter(e => e.availability_type === t && !(hideImported && e.import_overlap_warning)).length;
  const keep = e => (kind === 'all' || e.availability_type === kind) && !(hideImported && e.import_overlap_warning);

  // ---- month picker ----
  const months = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'Month' }, MONTH_DATES.map((_, i) => {
    const m = i + 1;
    return h('button', {
      class: 'chip' + (m === month ? ' on' : '') + (m === now ? ' today' : ''), type: 'button', 'data-key': 'm' + m,
      'aria-pressed': String(m === month), 'aria-label': monthName(m) + (m === now ? ' (this month)' : ''),
      onclick: () => { picked = m; redraw(ctx, 'm' + m); },
    }, monthShort(m));
  }));

  // ---- what kind of availability ----
  // Wraps rather than scrolls, so every choice stays in sight on a phone.
  const kinds = h('div', { class: 'chips', role: 'group', 'aria-label': 'Show' },
    h('button', { class: 'chip' + (kind === 'all' ? ' on' : ''), type: 'button', 'data-key': 'k-all', 'aria-pressed': String(kind === 'all'), onclick: () => { kind = 'all'; redraw(ctx, 'k-all'); } }, 'Everything'),
    ORDER.map(t => {
      const n = countOf(t);
      return h('button', {
        class: 'chip kind ' + AVAILABILITY[t].key + (kind === t ? ' on' : ''), type: 'button', 'data-key': 'k-' + t, 'aria-pressed': String(kind === t),
        disabled: n === 0 && kind !== t, onclick: () => { kind = t; redraw(ctx, 'k-' + t); },
      }, AVAILABILITY[t].label, h('span', { class: 'count' }, n));
    }));

  const hideBox = h('label', { class: 'check small' },
    h('input', {
      type: 'checkbox', id: 'albania-hide-imports', 'data-key': 'hide', checked: hideImported,
      onchange: e => {
        hideImported = e.target.checked;
        try {
          localStorage.setItem(PREF_IMPORTS, hideImported ? '1' : '0');
        } catch { /* fine */ }
        redraw(ctx, 'hide');
      },
    }),
    'Hide items that are often imported this month');

  root.append(
    h('div', { class: 'view-head' }, h('h1', null, 'Albania')),
    h('p', { class: 'quiet' }, 'What is in season from Albanian soil. Pick a month.'),
    months, kinds, hideBox);

  // ---- the month's produce ----
  const shownCount = all.filter(keep).length;
  // How many of the chosen kind are left out only because they are often imported.
  const hiddenCount = hideImported ? all.filter(e => (kind === 'all' || e.availability_type === kind) && e.import_overlap_warning).length : 0;
  root.append(h('p', { class: 'hint' }, `${monthName(month)}: ${shownCount} ${shownCount === 1 ? 'item' : 'items'}`
    + (kind !== 'all' ? ` (${AVAILABILITY[kind].long.toLowerCase()})` : '')
    + (hiddenCount ? `, ${hiddenCount} often-imported hidden` : '') + '.'));

  let any = false;
  for (const [group, title] of GROUPS) {
    const list = entries(month, group).filter(keep)
      .sort((a, b) => ORDER.indexOf(a.availability_type) - ORDER.indexOf(b.availability_type) || a.english_name.localeCompare(b.english_name));
    if (!list.length) continue;
    any = true;
    root.append(h('section', { class: 'group' },
      h('h2', { class: 'group-title' }, title, h('span', { class: 'count' }, list.length)),
      h('div', { class: 'list' }, list.map(e => h('button', { class: 'row produce', type: 'button', onclick: () => open(e) },
        h('span', { class: 'row-main' },
          h('span', null, e.english_name, h('span', { class: 'row-note inline' }, ' · ', h('span', { lang: 'sq' }, e.albanian_name))),
          h('span', { class: 'row-tags' }, badge(e.availability_type), e.note && h('span', { class: 'row-note' }, e.note)),
          e.import_overlap_warning && h('span', { class: 'row-note warn' }, icon('alert', 14), 'Often imported this month')))))));
  }
  if (!any) {
    const what = kind === 'all' ? 'in season' : AVAILABILITY[kind].long.toLowerCase();
    root.append(h('p', { class: 'quiet center' }, hiddenCount
      ? `Everything ${what} in ${monthName(month)} is often imported too, so it is hidden (${hiddenCount}). Untick “Hide items that are often imported” to see it.`
      : `Nothing ${what} in ${monthName(month)}.`));
  }

  root.append(h('p', { class: 'hint' },
    '“Often imported” means shops commonly add imported stock of that item in that month, so check the label. '
    + 'Months follow lowland and coastal timing; the mountains (Korçë, Kukës, Dibër, Tropojë) run two to four weeks later.'));

  // Give focus back to the control just used.
  if (refocus) {
    const el = root.querySelector(`[data-key="${refocus}"]`);
    refocus = null;
    if (el && !el.disabled) el.focus({ preventScroll: true });
  }
  // Keep the chosen month in view by scrolling the row sideways only, so the page does not jump.
  requestAnimationFrame(() => {
    const on = months.querySelector('.chip.on');
    if (on) months.scrollLeft = on.offsetLeft - months.offsetLeft - (months.clientWidth - on.offsetWidth) / 2;
  });
}
