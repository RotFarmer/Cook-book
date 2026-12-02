// Albania: fruits, vegetables and nuts grown only (or almost only) in Albania, with the months
// they are in season. Strictly speaking hardly any fruit or vegetable *species* grows only in
// Albania, so this lists native Albanian varieties and Albania-only protected products, each
// labelled with how exclusive it really is. The data is in js/data/albania.js.

import { h, sheet, empty } from '../util.js';
import { ALBANIA } from '../data/albania.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1));
const LONG = new Intl.DateTimeFormat(undefined, { month: 'long' });
const SHORT = new Intl.DateTimeFormat(undefined, { month: 'short' });
const monthName = m => LONG.format(MONTHS[m - 1]);
const monthLetter = m => SHORT.format(MONTHS[m - 1]).charAt(0).toUpperCase();

const GROUPS = [
  ['fruit', 'Fruit'],
  ['vegetable', 'Vegetables'],
  ['legume', 'Beans'],
  ['nut', 'Nuts'],
  ['herb', 'Herbs'],
];

export const EXCLUSIVITY = {
  only: { label: 'Only in Albania', text: 'A native Albanian variety that is not grown anywhere else.' },
  'almost-only': { label: 'Almost only in Albania', text: 'A native Albanian variety, grown elsewhere only in small amounts, mostly just across the border.' },
  'origin-only': { label: 'Protected Albanian origin', text: 'The plant also grows elsewhere, but this named product can only come from this part of Albania.' },
};

const EVIDENCE = {
  high: 'Well documented.',
  medium: 'Documented, though some details are thin.',
  low: 'Little has been written about it, so treat the details as a best guess.',
};

let month = 0; // 0 = all months; otherwise show what is in season that month

/** "September to November", "July and August", "October", or a list for gaps. */
export function monthRange(months) {
  const ms = [...new Set(months)].sort((a, b) => a - b);
  if (!ms.length) return '';
  // Runs of consecutive months, letting a run wrap from December into January.
  const runs = [];
  for (const m of ms) {
    const last = runs[runs.length - 1];
    if (last && m === last[last.length - 1] + 1) last.push(m);
    else runs.push([m]);
  }
  if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1].at(-1) === 12) runs[0] = [...runs.pop(), ...runs[0]];
  const say = r => (r.length === 1 ? monthName(r[0]) : r.length === 2 ? `${monthName(r[0])} and ${monthName(r[1])}` : `${monthName(r[0])} to ${monthName(r.at(-1))}`);
  const parts = runs.map(say);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

// Twelve small cells, January to December: harvest months filled, growing months tinted.
function strip(item, current) {
  return h('span', { class: 'mstrip', 'aria-hidden': 'true' }, MONTHS.map((_, i) => {
    const m = i + 1;
    const cls = item.harvest.includes(m) ? ' harvest' : item.growing.includes(m) ? ' growing' : '';
    return h('span', { class: 'mcell' + cls + (m === current ? ' now' : '') }, monthLetter(m));
  }));
}

function open(item) {
  const ex = EXCLUSIVITY[item.exclusivity];
  sheet({
    title: item.name_sq,
    content: [
      h('p', { class: 'quiet' }, [item.name !== item.name_sq && item.name, item.crop].filter(Boolean).join(' · ')),
      item.aka && h('p', { class: 'hint' }, 'Also called ' + item.aka),
      ex && h('div', { class: 'excl' }, h('span', { class: 'chip tag excl-' + item.exclusivity }, ex.label), h('p', { class: 'hint' }, item.why || ex.text)),
      h('p', null, item.description),
      h('section', { class: 'recipe-part' },
        h('h3', null, 'Season'),
        strip(item, new Date().getMonth() + 1),
        h('p', null, h('strong', null, 'In season: '), monthRange(item.harvest) || 'not known'),
        item.growing.length > 0 && h('p', null, h('strong', null, 'Growing: '), monthRange(item.growing)),
        item.season && h('p', { class: 'hint' }, item.season)),
      item.regions && h('section', { class: 'recipe-part' }, h('h3', null, 'Where it grows'), h('p', null, item.regions)),
      item.sources && item.sources.length > 0 && h('section', { class: 'recipe-part' },
        h('h3', null, 'Sources'),
        EVIDENCE[item.confidence] && h('p', { class: 'hint' }, EVIDENCE[item.confidence]),
        h('ul', { class: 'sources' }, item.sources.map(url => {
          let host = url;
          try {
            host = new URL(url).hostname.replace(/^www\./, '');
          } catch { /* show the text as it is */ }
          return h('li', null, h('a', { href: url, target: '_blank', rel: 'noopener' }, host));
        }))),
    ],
  });
}

export function render(root, ctx) {
  const now = new Date().getMonth() + 1;
  const items = ALBANIA.slice().sort((a, b) => a.name_sq.localeCompare(b.name_sq, 'sq'));

  root.append(
    h('div', { class: 'view-head' }, h('h1', null, 'Albania')),
    h('p', { class: 'quiet' }, 'Native Albanian fruits and vegetables, grown only or almost only in Albania, and when they are in season.'));

  if (!items.length) {
    root.append(empty('Nothing here yet', 'The list of Albanian varieties is still being put together.'));
    return;
  }

  const chip = (m, label) => h('button', {
    class: 'chip' + (month === m ? ' on' : '') + (m === now ? ' today' : ''), type: 'button', 'aria-pressed': String(month === m),
    onclick: () => { month = m; ctx.refresh(); },
  }, label);
  root.append(h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'Month' },
    chip(0, 'All months'), ...MONTHS.map((_, i) => chip(i + 1, SHORT.format(MONTHS[i])))));

  const shown = month ? items.filter(it => it.harvest.includes(month)) : items;
  root.append(h('p', { class: 'hint' }, month
    ? `${shown.length} in season in ${monthName(month)}.`
    : 'Filled months: in season. Shaded months: growing.'));

  if (!shown.length) {
    root.append(h('p', { class: 'quiet center' }, `Nothing on this list is in season in ${monthName(month)}.`));
  } else {
    for (const [kind, title] of GROUPS) {
      const list = shown.filter(it => it.kind === kind);
      if (!list.length) continue;
      root.append(h('section', { class: 'group' },
        h('h2', { class: 'group-title' }, title, h('span', { class: 'count' }, list.length)),
        h('div', { class: 'list' }, list.map(it => h('button', { class: 'row produce', type: 'button', onclick: () => open(it) },
          h('span', { class: 'row-main' },
            h('span', null, it.name_sq, h('span', { class: 'row-note inline' }, ' · ' + it.crop)),
            h('span', { class: 'row-note' }, (EXCLUSIVITY[it.exclusivity] || {}).label || ''),
            strip(it, now)))))));
    }
  }

  root.append(h('p', { class: 'hint' },
    'Hardly any fruit or vegetable species grows only in Albania. These are native Albanian varieties and Albania-only protected products; each says how exclusive it is. Months are for Albania and vary with altitude and the year.'));
}
