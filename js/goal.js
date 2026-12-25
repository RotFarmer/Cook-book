// Goal weight: where you started, where you are now, and how it is going. Plain calculations on
// weigh-ins sorted by date ({date: 'YYYY-MM-DD', kg}); every weight here is in kilograms.
//
// A goal is stored with the weights: {kg, by, startKg, startDate, setOn}
//   kg         the weight you are aiming for
//   by         an optional date to reach it by ('' for none)
//   startKg    the weight progress is measured from (null until there is a weigh-in)
//   startDate  the day of that weigh-in, or the day the goal was set if there was none yet
//   setOn      the day the goal was set; only weigh-ins from then on can reach it ('' in goals
//              saved before this was kept: weigh-ins from the start then count)
// A goal can go either way: up (to gain) or down (to lose).

import { addDays, parseYmd } from './util.js';

const DAY_MS = 86400000;
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / DAY_MS);

export const PACE_DAYS = 28; // the pace looks at the last four weeks of weigh-ins
const MIN_SPAN = 7; // and needs them to cover at least a week
export const STALE_DAYS = 14; // with no weigh-in for longer than this, there is no current pace
const STEADY = 0.05; // kg a week; slower than this counts as holding steady
const FAR_DAYS = 730; // estimates further out than two years are not given

const isYmd = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** A stored goal made safe to use, or null when there is none (or it is not a usable goal). */
export function cleanGoal(g) {
  if (!g || typeof g !== 'object') return null;
  const kg = Number(g.kg);
  if (!(kg > 0 && kg < 2000)) return null;
  const startDate = isYmd(g.startDate) ? g.startDate : '';
  const startKg = startDate && Number(g.startKg) > 0 ? Number(g.startKg) : null; // a start weight needs its day
  return { kg, by: isYmd(g.by) ? g.by : '', startKg, startDate, setOn: isYmd(g.setOn) ? g.setOn : '' };
}

/**
 * The weight progress is measured from: the one saved with the goal; else the first weigh-in
 * since the goal was set; else, when there are only earlier ones, the latest of those.
 */
export function startOf(goal, entries) {
  if (goal.startKg > 0) return { kg: goal.startKg, date: goal.startDate };
  const e = entries.find(x => x.date >= goal.startDate) || entries[entries.length - 1];
  return e ? { kg: e.kg, date: e.date } : null;
}

/**
 * How the goal stands. `round` turns kilograms into the number shown on screen (one decimal in
 * the chosen unit), so "reached" agrees with what you see.
 * Returns null until there is a weigh-in to measure from. Otherwise:
 *   start, latest   {kg, date}
 *   dir             +1 to gain, -1 to lose, 0 when the goal is the starting weight
 *   pct             0-100, how much of the way from start to goal the latest weigh-in is
 *   left            kg still to go from the latest weigh-in (positive: still to gain)
 *   reachedOn       date of the first weigh-in since the goal was set that got there; else, when
 *                   the latest weigh-in is there (one entered later, for an earlier day), its date;
 *                   else null
 *   atGoal          whether the latest weigh-in is at the goal or past it
 */
export function goalStatus(goal, entries, round) {
  const start = startOf(goal, entries);
  const latest = entries[entries.length - 1];
  if (!start || !latest) return null;
  const target = round(goal.kg);
  const dir = Math.sign(target - round(start.kg));
  const meets = kg => (dir > 0 ? round(kg) >= target : dir < 0 ? round(kg) <= target : round(kg) === target);
  const from = goal.setOn > start.date ? goal.setOn : start.date;
  const hit = dir === 0 ? { date: start.date } : entries.find(e => e.date >= from && meets(e.kg));
  const pct = dir === 0 ? 100 : Math.max(0, Math.min(100, ((latest.kg - start.kg) / (goal.kg - start.kg)) * 100));
  return {
    start, latest: { kg: latest.kg, date: latest.date }, dir, pct,
    left: goal.kg - latest.kg, reachedOn: hit ? hit.date : meets(latest.kg) ? latest.date : null, atGoal: meets(latest.kg),
  };
}

/** Whether the latest weigh-in is too old to say anything about the pace now. */
export const isStale = (status, today) => daysBetween(status.latest.date, today) > STALE_DAYS;

/**
 * The recent rate of change: a straight line fitted through the last four weeks of weigh-ins.
 * Returns {perWeek, perDay, days} (kg; days is how many days the weigh-ins cover), or null when
 * they cover less than a week.
 */
export function pace(entries) {
  if (entries.length < 2) return null;
  const last = entries[entries.length - 1].date;
  const from = addDays(last, -PACE_DAYS);
  const pts = entries.filter(e => e.date >= from).map(e => [daysBetween(from, e.date), e.kg]);
  if (pts.length < 2) return null;
  const days = pts[pts.length - 1][0] - pts[0][0];
  if (days < MIN_SPAN) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let num = 0;
  let den = 0;
  for (const [x, y] of pts) {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  }
  const perDay = num / den;
  return { perDay, perWeek: perDay * 7, days };
}

/**
 * When the goal would be reached at the recent pace, from the latest weigh-in:
 *   {kind: 'date', date}   on its way; date is never before `today`
 *   {kind: 'steady'}       holding about the same
 *   {kind: 'away'}         moving the other way
 *   {kind: 'far'}          on its way, but more than two years out
 *   {kind: 'unknown'}      not enough weigh-ins to tell
 */
export function estimate(status, p, today) {
  if (!p) return { kind: 'unknown' };
  if (Math.abs(p.perWeek) < STEADY) return { kind: 'steady' };
  if (Math.sign(p.perDay) !== Math.sign(status.left)) return { kind: 'away' };
  const days = Math.ceil(status.left / p.perDay - 1e-9); // 22.0000001 days is 22
  if (days > FAR_DAYS) return { kind: 'far' };
  const date = addDays(status.latest.date, days);
  return { kind: 'date', date: date < today ? today : date };
}

/**
 * What it takes to reach the goal by its date: {perWeek} (kg a week from the latest weigh-in,
 * signed like `left`, so it compares with the pace and estimate),
 * {today: true} on the day itself, or {passed: true} once it has gone by. Null without a date,
 * or while the latest weigh-in is at the goal.
 */
export function needed(goal, status, today) {
  if (!goal.by || status.atGoal) return null;
  const days = daysBetween(today, goal.by);
  if (days < 0) return { passed: true };
  if (days === 0) return { today: true };
  return { perWeek: (status.left / Math.max(1, daysBetween(status.latest.date, goal.by))) * 7 };
}

/** On track: at the recent pace the goal would be reached by its date. */
export const onTrack = (est, goal) => !!goal.by && est.kind === 'date' && est.date <= goal.by;
