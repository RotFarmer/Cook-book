// Albania: the fruits, vegetables and nuts grown in Albania and when each is in season there,
// plus Albania's own native varieties (grown only, or almost only, in Albania). English names
// come first, Albanian names underneath. The data is in js/data/albania.js.

import { h, sheet, empty } from '../util.js';
import { CROPS, ALBANIA as NATIVE } from '../data/albania.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1));
const LONG = new Intl.DateTimeFormat(undefined, { month: 'long' });
const SHORT = new Intl.DateTimeFormat(undefined, { month: 'short' });
const monthName = m => LONG.format(MONTHS[m - 1]);
const monthLetter = m => SHORT.format(MONTHS[m - 1]).charAt(0).toUpperCase();

const CROP_GROUPS = [
  ['fruit', 'Fruit'],
  ['citrus', 'Citrus and subtropical fruit'],
  ['melons-berries', 'Melons, grapes and berries'],
  ['vegetables', 'Vegetables'],
  ['leaves-herbs', 'Leaves and herbs'],
  ['roots-bulbs', 'Roots and bulbs'],
  ['beans-peas', 'Beans and peas'],
  ['nuts', 'Nuts'],
];
const NATIVE_GROUPS = [
  ['grapes', 'Grapes'],
  ['olives', 'Olives'],
  ['figs', 'Figs'],
  ['fruit', 'Other fruit'],
  ['nuts', 'Nuts'],
  ['vegetables', 'Vegetables and beans'],
];
const RANK = { high: 0, medium: 1, low: 2 };
const SCALE = { major: 'Major Albanian crop', common: 'Widely grown', minor: 'Grown on a small scale' };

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

// 'grown': everything grown in Albania; 'native': Albania's own varieties
let mode = CROPS.length ? 'grown' : 'native';
let month = 0; // 0 = all months; otherwise what is in season that month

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

// "Autumn", "Summer and autumn": the seasons the months fall in, in calendar order of the run.
const SEASON_OF = m => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
export function seasons(months) {
  const ms = [...new Set(months)].sort((a, b) => a - b);
  // Start a winter-spanning range (e.g. November to March) at its first month.
  const wraps = ms.includes(12) && ms.includes(1);
  if (wraps) {
    let start = 0;
    while (start < ms.length - 1 && ms[start + 1] === ms[start] + 1) start++;
    ms.push(...ms.splice(0, start + 1));
  }
  const out = [];
  for (const m of ms) if (!out.includes(SEASON_OF(m))) out.push(SEASON_OF(m));
  if (out.length === 4) return 'All year';
  const text = out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out.at(-1)}` : out[0] || '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const greenhouse = item => item.greenhouse || [];
const inSeason = (item, m) => item.harvest.includes(m) || greenhouse(item).includes(m);

// Twelve small cells, January to December: in season filled, from greenhouses dotted,
// growing tinted.
function strip(item, current) {
  return h('span', { class: 'mstrip', 'aria-hidden': 'true' }, MONTHS.map((_, i) => {
    const m = i + 1;
    const cls = item.harvest.includes(m) ? ' harvest' : greenhouse(item).includes(m) ? ' glass' : item.growing.includes(m) ? ' growing' : '';
    return h('span', { class: 'mcell' + cls + (m === current ? ' now' : '') }, monthLetter(m));
  }));
}

function sourcesPart(item) {
  return item.sources && item.sources.length > 0 && h('section', { class: 'recipe-part' },
    h('h3', null, 'Sources'),
    EVIDENCE[item.confidence] && h('p', { class: 'hint' }, EVIDENCE[item.confidence]),
    h('ul', { class: 'sources' }, item.sources.map(url => {
      let host = url;
      try {
        host = new URL(url).hostname.replace(/^www\./, '');
      } catch { /* show the text as it is */ }
      return h('li', null, h('a', { href: url, target: '_blank', rel: 'noopener' }, host));
    })));
}

function seasonPart(item) {
  const now = new Date().getMonth() + 1;
  return h('section', { class: 'recipe-part' },
    h('h3', null, 'Season'),
    strip(item, now),
    h('p', null, h('strong', null, 'In season: '), item.harvest.length ? `${seasons(item.harvest)}: ${monthRange(item.harvest)}` : 'not known'),
    greenhouse(item).length > 0 && h('p', null, h('strong', null, 'From greenhouses: '), monthRange(greenhouse(item))),
    item.growing.length > 0 && h('p', null, h('strong', null, 'Growing: '), monthRange(item.growing)),
    item.season && h('p', { class: 'hint' }, item.season));
}

function openNative(item) {
  const ex = EXCLUSIVITY[item.exclusivity];
  sheet({
    title: item.name,
    content: [
      h('p', { class: 'quiet' }, [item.name_sq, item.crop].filter(Boolean).join(' · ')),
      item.aka && h('p', { class: 'hint' }, 'Also called ' + item.aka),
      ex && h('div', { class: 'excl' }, h('span', { class: 'chip tag excl-' + item.exclusivity }, ex.label), h('p', { class: 'hint' }, item.why || ex.text)),
      h('p', null, item.description),
      seasonPart(item),
      item.regions && h('section', { class: 'recipe-part' }, h('h3', null, 'Where it grows'), h('p', null, item.regions)),
      sourcesPart(item),
    ],
  });
}

const nativesOf = crop => NATIVE.filter(n => n.crop_id === crop.id);

function openCrop(crop) {
  const natives = nativesOf(crop);
  const s = sheet({
    title: crop.name,
    content: [
      h('p', { class: 'quiet' }, [crop.name_sq, SCALE[crop.scale]].filter(Boolean).join(' · ')),
      seasonPart(crop),
      crop.regions && h('section', { class: 'recipe-part' }, h('h3', null, 'Where it grows in Albania'), h('p', null, crop.regions)),
      natives.length > 0 && h('section', { class: 'recipe-part' },
        h('h3', null, 'Native Albanian varieties'),
        h('div', { class: 'list' }, natives.map(n => h('button', {
          class: 'row', type: 'button', onclick: () => { s.close(); openNative(n); },
        }, h('span', { class: 'row-main' }, h('span', null, n.name), h('span', { class: 'row-note' }, [n.name_sq !== n.name && n.name_sq, (EXCLUSIVITY[n.exclusivity] || {}).label].filter(Boolean).join(' · '))))))),
      sourcesPart(crop),
    ],
  });
}

function row(item, now, onclick, note) {
  return h('button', { class: 'row produce', type: 'button', onclick },
    h('span', { class: 'row-main' },
      h('span', null, item.name, item.name_sq && item.name_sq !== item.name && h('span', { class: 'row-note inline' }, ' · ' + item.name_sq)),
      h('span', { class: 'row-note' }, note),
      strip(item, now)));
}

export function render(root, ctx) {
  const now = new Date().getMonth() + 1;
  const byName = (a, b) => a.name.localeCompare(b.name);
  const crops = CROPS.slice().sort(byName);
  const natives = NATIVE.slice().sort((a, b) => (RANK[a.confidence] ?? 3) - (RANK[b.confidence] ?? 3) || byName(a, b));

  const tab = (id, label) => h('button', {
    class: 'seg wide' + (mode === id ? ' on' : ''), type: 'button', 'aria-pressed': String(mode === id),
    onclick: () => { mode = id; ctx.refresh(); },
  }, label);
  root.append(
    h('div', { class: 'view-head' }, h('h1', null, 'Albania')),
    CROPS.length > 0 && h('div', { class: 'segs', role: 'group', 'aria-label': 'Which list' }, tab('grown', 'Grown in Albania'), tab('native', 'Native varieties')),
    h('p', { class: 'quiet' }, mode === 'grown'
      ? 'Fruits, vegetables and nuts grown in Albania, and when each is in season there.'
      : 'Albania’s own varieties, grown only or almost only in Albania.'));

  const items = mode === 'grown' ? crops : natives;
  if (!items.length) {
    root.append(empty('Nothing here yet', 'This list is still being put together.'));
    return;
  }

  const chip = (m, label) => h('button', {
    class: 'chip' + (month === m ? ' on' : '') + (m === now ? ' today' : ''), type: 'button', 'aria-pressed': String(month === m),
    onclick: () => { month = m; ctx.refresh(); },
  }, label);
  root.append(h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'Month' },
    chip(0, 'All months'), ...MONTHS.map((_, i) => chip(i + 1, SHORT.format(MONTHS[i])))));

  const shown = month ? items.filter(it => inSeason(it, month)) : items;
  root.append(h('p', { class: 'hint legend' }, month
    ? `${shown.length} in season in ${monthName(month)}.`
    : [h('span', { class: 'mcell harvest key' }, ''), ' in season ', h('span', { class: 'mcell glass key' }, ''), ' from greenhouses ', h('span', { class: 'mcell growing key' }, ''), ' growing']));

  if (!shown.length) {
    root.append(h('p', { class: 'quiet center' }, `Nothing on this list is in season in ${monthName(month)}.`));
  } else if (mode === 'grown') {
    for (const [group, title] of CROP_GROUPS) {
      const list = shown.filter(it => it.group === group);
      if (!list.length) continue;
      root.append(h('section', { class: 'group' },
        h('h2', { class: 'group-title' }, title, h('span', { class: 'count' }, list.length)),
        h('div', { class: 'list' }, list.map(c => {
          const onlyGlass = month && !c.harvest.includes(month);
          const n = nativesOf(c).length;
          const note = [
            onlyGlass ? 'From greenhouses this month' : c.harvest.length ? seasons(c.harvest) : 'Season not known',
            n > 0 && `${n} native ${n === 1 ? 'variety' : 'varieties'}`,
          ].filter(Boolean).join(' · ');
          return row(c, now, () => openCrop(c), note);
        }))));
    }
  } else {
    for (const [group, title] of NATIVE_GROUPS) {
      const list = shown.filter(it => it.group === group);
      if (!list.length) continue;
      root.append(h('section', { class: 'group' },
        h('h2', { class: 'group-title' }, title, h('span', { class: 'count' }, list.length)),
        h('div', { class: 'list' }, list.map(n => row(n, now, () => openNative(n),
          [(EXCLUSIVITY[n.exclusivity] || {}).label, n.harvest.length ? seasons(n.harvest) : 'Season not known'].filter(Boolean).join(' · '))))));
    }
  }

  root.append(h('p', { class: 'hint' }, mode === 'grown'
    ? 'Months are for Albania: the coast is earlier than the mountains, and the timing shifts a little from year to year.'
    : 'Hardly any fruit or vegetable species grows only in Albania; these are native Albanian varieties and Albania-only protected products, each labelled with how exclusive it is. Few native vegetables are written about, so that group is short.'));
}
