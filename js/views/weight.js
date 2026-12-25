// Body weight over time: one entry per day, a goal to aim for, a line chart, and the list behind it.

import { store } from '../store.js';
import { h, icon, empty, confirmBtn, today, addDays, parseYmd, shortDate, fullDate, toast, sheet, field } from '../util.js';
import { cleanGoal, startOf, goalStatus, isStale, pace, estimate, needed, onTrack } from '../goal.js';

const KG_PER_LB = 0.45359237;
const RANGES = [['1m', '1 month', 31], ['3m', '3 months', 92], ['1y', '1 year', 366], ['all', 'All', 0]];
let range = '3m';
let refocus = []; // data-keys to try for focus once the goal sheet has closed and the screen is redrawn
// A weigh-in being typed survives the screen being redrawn (closing the goal sheet redraws it).
let draft = { date: '', value: '', unit: '', day: '' };

const WITH_YEAR = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
// "Mar 1", or "Mar 1, 2027" when it is not this year.
const when = s => (s.slice(0, 4) === today().slice(0, 4) ? shortDate(s) : WITH_YEAR.format(parseYmd(s)));

export function render(root, ctx) {
  const settings = store.data.settings;
  const unit = settings.unit === 'kg' ? 'kg' : 'lb';
  const inUnit = kg => (unit === 'kg' ? kg : kg / KG_PER_LB);
  const show = kg => inUnit(kg).toFixed(1);
  const round = kg => Math.round(inUnit(kg) * 10) / 10; // the number shown on screen
  const u = { unit, inUnit, show, round };
  const entries = store.data.weights.entries.slice().sort((a, b) => a.date.localeCompare(b.date));
  const goal = cleanGoal(store.data.weights.goal); // null for none, or for stored data that is not a usable goal

  const unitBtn = u => h('button', {
    class: 'seg' + (unit === u ? ' on' : ''), type: 'button', 'aria-pressed': String(unit === u),
    onclick: () => {
      if (unit === u) return;
      settings.unit = u;
      store.save('settings');
      ctx.refresh();
    },
  }, u);
  root.append(h('div', { class: 'view-head' },
    h('h1', null, 'Body weight'),
    h('div', { class: 'segs', role: 'group', 'aria-label': 'Unit' }, unitBtn('lb'), unitBtn('kg'))));

  // ---- add / replace an entry ----
  // A draft is for today, in this unit; a picked day is kept only along with a typed weight.
  if (draft.unit !== unit || draft.day !== today()) draft = { date: '', value: '', unit, day: today() };
  if (!draft.value) draft.date = '';
  const dateIn = h('input', {
    type: 'date', id: 'weight-date', 'aria-label': 'Date', value: draft.date && draft.date <= today() ? draft.date : today(), max: today(),
    onchange: e => { draft.date = e.target.value; },
  });
  const valueIn = h('input', {
    type: 'number', id: 'weight-value', inputmode: 'decimal', step: '0.1', min: '1', max: '1500',
    placeholder: 'Weight', 'aria-label': `Weight in ${unit}`, value: draft.value,
    oninput: e => { draft.value = e.target.value; },
  });
  const form = h('form', {
    class: 'add-row weight-form',
    onsubmit: e => {
      e.preventDefault();
      const v = parseFloat(valueIn.value);
      const d = dateIn.value;
      if (!d || !(v > 0)) {
        valueIn.focus();
        return;
      }
      const kg = unit === 'kg' ? v : v * KG_PER_LB;
      const list = store.data.weights.entries;
      const before = goal && goalStatus(goal, entries, round);
      const existing = list.find(x => x.date === d);
      const wasKg = existing ? existing.kg : null;
      if (existing) existing.kg = kg;
      else list.push({ date: d, kg });
      list.sort((a, b) => a.date.localeCompare(b.date));
      if (goal) {
        if (goal.startKg > 0 && existing && goal.startDate === d && goal.startKg === wasKg) {
          store.data.weights.goal.startKg = kg; // corrected the weigh-in progress is measured from
        } else if (!(goal.startKg > 0)) {
          // A goal set before any weigh-in is measured from the first one that comes.
          const first = startOf(goal, list);
          Object.assign(store.data.weights.goal, { startKg: first.kg, startDate: first.date });
        }
      }
      store.save('weights');
      draft = { date: '', value: '', unit, day: today() };
      const after = goal && goalStatus(cleanGoal(store.data.weights.goal), list, round);
      const reachedNow = after && after.reachedOn && after.atGoal && !(before && before.reachedOn);
      toast(reachedNow ? 'Goal reached! 🎉' : existing ? 'Updated' : 'Saved');
      ctx.refresh();
    },
  }, dateIn, valueIn, h('button', { class: 'btn primary', type: 'submit' }, 'Save'));

  if (!entries.length) {
    root.append(form, empty('No weigh-ins yet', 'Add today’s weight above. Your chart appears once you have a couple of entries.'),
      goalPart(goal, entries, u, ctx));
    focusAgain(root);
    return;
  }

  // ---- headline + chart ----
  const cutoff = RANGES.find(r => r[0] === range)[2];
  const from = cutoff ? addDays(today(), -cutoff) : '';
  const inRange = entries.filter(e => e.date >= from);
  const latest = entries[entries.length - 1];
  const first = inRange[0];

  let change = 'One entry in this period';
  if (!inRange.length) change = 'No entries in this period';
  else if (inRange.length > 1) {
    const diff = inUnit(latest.kg) - inUnit(first.kg);
    const sign = diff > 0.05 ? '+' : diff < -0.05 ? '−' : '';
    change = sign
      ? `${sign}${Math.abs(diff).toFixed(1)} ${unit} since ${shortDate(first.date)}`
      : `No change since ${shortDate(first.date)}`;
  }

  root.append(
    h('div', { class: 'hero' },
      h('div', { class: 'hero-num' }, show(latest.kg), h('span', { class: 'hero-unit' }, unit)),
      h('div', { class: 'quiet' }, `${latest.date === today() ? 'Today' : fullDate(latest.date)} · ${change}`)),
    goalPart(goal, entries, u, ctx),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Period' }, RANGES.map(([id, label]) =>
      h('button', {
        class: 'chip' + (range === id ? ' on' : ''), type: 'button', 'aria-pressed': String(range === id),
        onclick: () => { range = id; ctx.refresh(); },
      }, label))));

  if (inRange.length) {
    const width = Math.max(260, Math.min(root.clientWidth || 320, 720));
    root.append(chart(inRange.map(e => ({ date: e.date, v: inUnit(e.kg) })), width, unit, goal ? inUnit(goal.kg) : null));
  }

  // ---- the entries themselves (also the table view of the chart) ----
  root.append(
    form,
    h('p', { class: 'hint' }, 'One entry per day. Saving the same day again replaces it.'),
    h('section', { class: 'group' },
      h('h2', { class: 'group-title' }, 'History', h('span', { class: 'count' }, entries.length)),
      h('div', { class: 'list' }, entries.slice().reverse().map(e =>
        h('div', { class: 'row middle' },
          h('span', { class: 'row-main' }, fullDate(e.date)),
          h('span', { class: 'num' }, `${show(e.kg)} ${unit}`),
          confirmBtn([icon('trash', 18)], 'Delete?', () => {
            const d = store.data.weights;
            d.entries = d.entries.filter(x => x.date !== e.date);
            const g = cleanGoal(d.goal);
            if (g && g.startKg > 0 && g.startDate === e.date && g.startKg === e.kg) {
              // The weigh-in progress was measured from is gone: measure from the next one instead.
              const next = startOf({ ...g, startKg: null }, d.entries.slice().sort((a, b) => a.date.localeCompare(b.date)));
              Object.assign(d.goal, next ? { startKg: next.kg, startDate: next.date } : { startKg: null });
            }
            store.save('weights');
            ctx.refresh();
          }, 'icon-btn danger'))))));
  focusAgain(root);
}

// After the goal sheet closes the screen is redrawn; give focus back to the button that opened
// it, or to the goal's button when that one is gone (a goal set, or removed).
function focusAgain(root) {
  const keys = refocus;
  refocus = [];
  for (const key of keys) {
    const el = root.querySelector(`[data-key="${key}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      return;
    }
  }
}

// ---------- goal weight ----------

// The goal card: how far along you are, your recent pace, and when you might get there. Without
// a goal, a button to set one.
function goalPart(goal, entries, u, ctx) {
  const { unit, show, round } = u;
  if (!goal) {
    return h('button', { class: 'goal-add', type: 'button', 'data-key': 'goal-add', onclick: () => goalSheet(ctx, u, entries, null, 'goal-add') },
      icon('flag', 20), 'Set a goal weight');
  }
  const st = goalStatus(goal, entries, round);
  const reached = !!(st && st.reachedOn && st.atGoal); // got there, and still there
  const card = h('section', { class: 'card goal' + (reached ? ' done' : ''), 'aria-label': 'Goal weight' },
    h('div', { class: 'goal-head' },
      h('span', { class: 'goal-icon' }, icon(reached ? 'check' : 'flag', 20)),
      h('div', { class: 'goal-title' },
        h('span', { class: 'goal-label' }, reached ? 'Goal reached' : 'Goal'),
        h('span', { class: 'goal-num' }, `${show(goal.kg)} ${unit}`,
          goal.by && !reached && [' ', h('span', { class: 'goal-by' }, `· by ${when(goal.by)}`)])),
      h('button', {
        class: 'icon-btn', type: 'button', 'data-key': 'goal-edit', 'aria-label': 'Edit goal',
        onclick: () => goalSheet(ctx, u, entries, goal, 'goal-edit'),
      }, icon('pencil', 20))));
  if (!st) {
    card.append(h('p', { class: 'quiet' }, 'Add a weigh-in and your progress toward it shows here.'));
    return card;
  }

  // Amounts are worked out from the numbers on screen, so "0.3 to go" matches what you see.
  const gap = Math.abs(round(goal.kg) - round(st.latest.kg));
  const gapText = `${gap.toFixed(1)} ${unit}`;
  // Not shown as 100% until it is reached, nor as more than 0% when no closer than at the start.
  const pct = reached ? 100 : st.dir === 0 ? 0 : Math.min(99, Math.floor(st.pct + 1e-9)); // 55.99999 is 56
  const behind = st.dir * (round(st.latest.kg) - round(st.start.kg)); // below zero: moved away since the start
  let summary;
  if (reached) {
    summary = gap === 0 ? 'Right on your goal now.' : `Now ${gapText} ${round(st.latest.kg) > round(goal.kg) ? 'above' : 'below'} it.`;
  } else if (st.dir === 0) { // a goal to stay at the weight you started from
    summary = `Now ${gapText} ${round(st.latest.kg) > round(goal.kg) ? 'above' : 'below'} it.`;
  } else if (behind < 0) {
    summary = `${Math.abs(behind).toFixed(1)} ${unit} ${st.dir > 0 ? 'below' : 'above'} where you started · ${gapText} to go`;
  } else {
    summary = `${pct}% of the way · ${gapText} to go`;
  }

  card.append(
    h('div', {
      class: 'goal-bar', role: 'progressbar', 'aria-label': 'Progress toward your goal',
      'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-valuetext': summary,
    }, h('span', { class: 'goal-fill', style: { width: pct + '%' } })),
    h('div', { class: 'goal-ends' },
      h('span', null, `From ${show(st.start.kg)} ${unit}`), h('span', null, `Goal ${show(goal.kg)} ${unit}`)));

  const notes = h('div', { class: 'goal-notes' });
  card.append(notes);
  if (reached) {
    notes.append(
      h('p', { class: 'goal-summary' }, `You got there on ${when(st.reachedOn)}. 🎉`),
      h('p', { class: 'quiet' }, summary));
    card.append(h('div', { class: 'btn-row' },
      h('button', { class: 'btn small', type: 'button', 'data-key': 'goal-new', onclick: () => goalSheet(ctx, u, entries, null, 'goal-new') }, 'Set a new goal')));
    return card;
  }

  notes.append(h('p', { class: 'goal-summary' }, summary));
  if (st.reachedOn) notes.append(h('p', { class: 'quiet' }, `You reached it on ${when(st.reachedOn)}.`));

  const t = today();
  const stale = isStale(st, t);
  const p = stale ? null : pace(entries);
  const est = estimate(st, p, t);
  const rate = kgw => {
    const v = u.inUnit(Math.abs(kgw));
    return v < 0.05 ? `less than 0.1 ${unit} a week` : `${kgw > 0 ? '+' : '−'}${v.toFixed(1)} ${unit} a week`;
  };
  const over = p && (p.days >= 14 ? `the last ${Math.round(p.days / 7)} weeks` : `the last ${p.days} days`);
  const paceText = stale ? `No weigh-ins since ${when(st.latest.date)}, so your recent pace isn’t known.` : {
    unknown: 'Weigh in over a week or more to see your pace and when you might get there.',
    steady: `Your weight has held about steady over ${over}.`,
    away: `Over ${over} your weight has gone the other way (${p && rate(p.perWeek)}).`,
    far: `At ${p && rate(p.perWeek)} (${over}), it would take more than two years.`,
    date: `At ${p && rate(p.perWeek)} (${over}), you would get there around ${est.date && when(est.date)}.`,
  }[est.kind];
  notes.append(h('p', { class: 'quiet' }, paceText));

  const need = needed(goal, st, t);
  if (need && need.passed) {
    notes.append(h('p', { class: 'quiet' }, `The date you picked, ${when(goal.by)}, has passed. Edit the goal to choose a new one.`));
  } else if (need && need.today) {
    notes.append(h('p', { class: 'quiet' }, `Today is the day you picked: ${gapText} to go.`));
  } else if (need) {
    notes.append(h('p', { class: 'quiet' }, `To get there by ${when(goal.by)}: ${rate(need.perWeek)}.`,
      onTrack(est, goal) ? h('span', { class: 'goal-ok' }, ' You’re on track.') : null));
  }
  return card;
}

// Set a goal, or change or remove the one you have (`existing` null starts a new one). Progress
// can be measured from your latest weigh-in, your first one, or, when changing a goal, from where
// it started. `opener` is the data-key of the button that opened it, to give focus back to.
function goalSheet(ctx, u, entries, existing, opener) {
  const { unit, show, round } = u;
  const latest = entries[entries.length - 1] || null;
  const first = entries[0] || null;
  const start = existing && startOf(existing, entries);
  const shown = existing ? u.inUnit(existing.kg).toFixed(1) : '';
  const valueIn = h('input', {
    type: 'number', id: 'goal-value', inputmode: 'decimal', step: '0.1', min: '1', max: '1500', autocomplete: 'off',
    placeholder: unit, value: shown,
  });
  const byIn = h('input', { type: 'date', id: 'goal-by', min: addDays(today(), 1), value: existing && existing.by ? existing.by : '' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });

  // Where progress is measured from: each choice once, even when two are the same weigh-in.
  const same = (a, b) => a && b && a.date === b.date && a.kg === b.kg;
  const label = e => `${show(e.kg)} ${unit} on ${when(e.date)}`;
  const choices = [];
  if (start) choices.push(['keep', `As before: ${label(start)}`, { startKg: start.kg, startDate: start.date }]);
  if (latest && !same(latest, start)) choices.push(['latest', `Latest: ${label(latest)}`, { startKg: latest.kg, startDate: latest.date }]);
  if (first && first !== latest && !same(first, start)) choices.push(['first', `First: ${label(first)}`, { startKg: first.kg, startDate: first.date }]);
  const startIn = choices.length > 1 && h('select', { id: 'goal-start' }, choices.map(([v, text]) => h('option', { value: v }, text)));
  const startPart = startIn ? field('Measure progress from', startIn)
    : h('p', { class: 'hint' }, choices.length ? `Progress is measured from ${label(start || latest)}.` : 'Progress will be measured from your next weigh-in.');

  const fail = (msg, el) => {
    err.textContent = msg;
    err.hidden = false;
    el.focus();
  };
  function save(e) {
    e.preventDefault();
    const typed = valueIn.value.trim();
    const v = parseFloat(typed);
    if (!(v >= 1 && v <= 1500)) return fail('Enter the weight you are aiming for.', valueIn);
    const by = byIn.value;
    if (by && by <= today() && !(existing && by === existing.by)) return fail('Pick a date after today, or leave it empty.', byIn);
    // Left as it was: keep the exact weight (it is shown rounded, and may have been set in the other unit).
    const kg = existing && typed === shown ? existing.kg : unit === 'kg' ? v : v * KG_PER_LB;
    const choice = startIn ? choices.find(c => c[0] === startIn.value) : choices[0];
    const unchanged = existing && kg === existing.kg && (!choice || choice[0] === 'keep');
    const base = choice ? choice[2] : { startKg: null, startDate: (unchanged && existing.startDate) || today() };
    if (!unchanged && base.startKg > 0) {
      if (round(kg) === round(base.startKg)) {
        return fail(`That is the weight progress is measured from (${show(base.startKg)} ${unit}). Pick a different goal.`, valueIn);
      }
      if (latest && round(kg) === round(latest.kg)) {
        return fail(`That is your latest weigh-in (${show(latest.kg)} ${unit}). Pick a different goal.`, valueIn);
      }
      // A start on the far side of the goal would make it a goal the other way, and already met.
      if (latest && Math.sign(round(kg) - round(latest.kg)) !== Math.sign(round(kg) - round(base.startKg))) {
        return fail(`From ${show(base.startKg)} ${unit} you are already past ${show(kg)} ${unit}. Measure from your latest weigh-in, or pick a different goal.`, startIn || valueIn);
      }
    }
    // Only weigh-ins from the day a goal is set can reach it; changing just the date keeps that day.
    const setOn = unchanged ? existing.setOn : today();
    store.data.weights.goal = { kg, by: by || '', ...base, setOn };
    store.save('weights');
    s.close();
  }

  const s = sheet({
    title: existing ? 'Edit goal' : 'Set a goal weight',
    content: [
      h('form', { class: 'stack', novalidate: true, onsubmit: save },
        field(`Goal weight (${unit})`, valueIn, 'Higher or lower than now: both work.'),
        field('Reach it by (optional)', byIn, 'Leave empty for no date.'),
        startPart,
        err,
        h('button', { type: 'submit', hidden: true, tabindex: '-1', 'aria-hidden': 'true' })), // Enter saves
    ],
    footer: [
      existing && confirmBtn('Remove goal', 'Tap again to remove', () => {
        store.data.weights.goal = null;
        store.save('weights');
        s.close();
      }),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn primary', type: 'button', onclick: save }, 'Save'),
    ],
    onclose: () => {
      refocus = [opener, store.data.weights.goal ? 'goal-edit' : 'goal-add'];
      ctx.refresh();
    },
  });
}

function niceTicks(lo, hi, n) {
  if (hi - lo < 1) {
    const mid = (hi + lo) / 2;
    lo = mid - 1;
    hi = mid + 1;
  }
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
  const ticks = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 2; v += step) {
    ticks.push(+v.toFixed(6));
  }
  return ticks;
}

function chart(pts, W, unit, goalV = null) {
  const H = 200;
  const m = { t: 16, r: 48, b: 28, l: 42 }; // right margin holds the latest value's label
  const time = d => parseYmd(d).getTime();
  const t0 = time(pts[0].date);
  const t1 = time(pts[pts.length - 1].date);
  // The goal is drawn as a dashed line, so the scale reaches it too.
  const vals = pts.map(p => p.v).concat(goalV == null ? [] : [goalV]);
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals), 3);
  const d0 = ticks[0];
  const d1 = ticks[ticks.length - 1];
  const x = d => (t1 === t0 ? (m.l + W - m.r) / 2 : m.l + ((time(d) - t0) / (t1 - t0)) * (W - m.l - m.r));
  const y = v => m.t + (1 - (v - d0) / (d1 - d0)) * (H - m.t - m.b);
  const xy = pts.map(p => [x(p.date), y(p.v)]);
  const r1 = n => n.toFixed(1);
  const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${r1(px)} ${r1(py)}`).join('');
  const base = H - m.b;
  const last = xy[xy.length - 1];
  const tickLabel = v => (Number.isInteger(v) ? String(v) : v.toFixed(1));

  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Line chart of body weight in ${unit}, ` +
    `${pts.length} entries from ${shortDate(pts[0].date)} to ${shortDate(pts[pts.length - 1].date)}` +
    `${goalV == null ? '' : `, goal ${goalV.toFixed(1)} ${unit}`}">`;
  for (const t of ticks) {
    svg += `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${r1(y(t))}" y2="${r1(y(t))}"/>` +
      `<text class="ch-tick" x="${m.l - 8}" y="${r1(y(t) + 4)}" text-anchor="end">${tickLabel(t)}</text>`;
  }
  if (goalV != null) {
    const gy = r1(y(goalV));
    svg += `<line class="ch-goal" x1="${m.l}" x2="${W - m.r}" y1="${gy}" y2="${gy}"/>` +
      `<text class="ch-goal-label" x="${m.l + 4}" y="${r1(y(goalV) - 6)}" text-anchor="start">Goal ${goalV.toFixed(1)}</text>`;
  }
  if (pts.length > 1) {
    svg += `<path class="ch-area" d="${line}L${r1(last[0])} ${base}L${r1(xy[0][0])} ${base}Z"/>` +
      `<path class="ch-line" d="${line}"/>` +
      `<text class="ch-tick" x="${m.l}" y="${H - 8}" text-anchor="start">${shortDate(pts[0].date)}</text>` +
      `<text class="ch-tick" x="${W - m.r}" y="${H - 8}" text-anchor="end">${shortDate(pts[pts.length - 1].date)}</text>`;
    if (pts.length <= 40) {
      for (const [px, py] of xy.slice(0, -1)) svg += `<circle class="ch-dot" cx="${r1(px)}" cy="${r1(py)}" r="3.5"/>`;
    }
  } else {
    svg += `<text class="ch-tick" x="${r1(last[0])}" y="${H - 8}" text-anchor="middle">${shortDate(pts[0].date)}</text>`;
  }
  svg += `<line class="ch-cross" x1="0" x2="0" y1="${m.t - 8}" y2="${base}" visibility="hidden"/>` +
    `<circle class="ch-dot end" cx="${r1(last[0])}" cy="${r1(last[1])}" r="5"/>` +
    `<text class="ch-value" x="${r1(last[0] + 10)}" y="${r1(last[1] + 4.5)}" text-anchor="start">${pts[pts.length - 1].v.toFixed(1)}</text>` +
    `<circle class="ch-dot hover" cx="0" cy="0" r="5" visibility="hidden"/>` +
    '</svg>';

  const tip = h('div', { class: 'chart-tip', hidden: true });
  const box = h('div', { class: 'chart' });
  box.innerHTML = svg;
  box.append(tip);
  const cross = box.querySelector('.ch-cross');
  const dot = box.querySelector('.ch-dot.hover');

  function point(e) {
    const rect = box.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 1; i < xy.length; i++) if (Math.abs(xy[i][0] - px) < Math.abs(xy[best][0] - px)) best = i;
    const [bx, by] = xy[best];
    cross.setAttribute('x1', bx);
    cross.setAttribute('x2', bx);
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', bx);
    dot.setAttribute('cy', by);
    dot.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('strong', null, `${pts[best].v.toFixed(1)} ${unit}`), h('span', null, fullDate(pts[best].date)));
    tip.hidden = false;
    const scale = rect.width / W;
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(bx * scale, rect.width - half)) + 'px';
  }
  function leave() {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  }
  box.addEventListener('pointermove', point);
  box.addEventListener('pointerdown', point);
  box.addEventListener('pointerleave', leave);
  box.addEventListener('pointercancel', leave);
  return box;
}
