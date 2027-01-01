// Works out periods, phases and forecasts from what was logged. No screen here, so the tests can check the sums.
// Where the numbers come from: 612,613 cycles averaged 29.3 days, and the time before ovulation varies far more than the time
// after it (Bull 2019). An egg is released about 10 to 16 days before the next period (NHS). Conception is possible on the five
// days before ovulation and the day itself (Wilcox 1995). Waking temperature rises by about 0.2 °C afterwards (AAFP).
import { addDays, daysBetween } from './dates.js';

const TYPICAL = 29, AFTER = 13, PERIOD = 5;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n)), mean = a => a.reduce((t, x) => t + x, 0) / a.length;
const middle = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const celsius = t => (t > 60 ? ((t - 32) * 5) / 9 : t);

// Bleeding with up to two clear days in it is one period. Spotting alone never starts one, and bleeding within two weeks of the
// last start is kept apart as "between periods". start: 'yes' or 'no' on a day overrules all that.
export function periods(days) {
  const out = [], between = [];
  let now = null;
  for (const d of days.filter(d => d.flow >= 2).sort((a, b) => a.date.localeCompare(b.date))) {
    if (now && d.start !== 'yes' && daysBetween(now.end, d.date) <= 3) { now.end = d.date; now.days++; continue; }
    const last = out.at(-1);
    now = { start: d.date, end: d.date, days: 1 };
    (d.start === 'no' || (last && d.start !== 'yes' && daysBetween(last.start, d.date) < 15) ? between : out).push(now);
  }
  return { list: out.map(p => ({ ...p, length: daysBetween(p.start, p.end) + 1 })), between };
}
// Signs that ovulation happened between two dates. Temperature is the surest, then a test, then fluid.
export function ovulation(days, from, to) {
  const list = days.filter(d => d.date >= from && d.date < to).sort((a, b) => a.date.localeCompare(b.date));
  const temps = list.filter(d => d.temp && daysBetween(from, d.date) >= 5).map(d => ({ date: d.date, t: celsius(Number(d.temp)) })).filter(x => x.t > 34 && x.t < 39);
  for (let i = 6; i + 2 < temps.length; i++) {
    const base = Math.max(...temps.slice(i - 6, i).map(x => x.t)), up = temps.slice(i, i + 3);
    if (up.every(x => x.t > base + 0.001) && up[2].t >= base + 0.199 && daysBetween(up[0].date, up[2].date) <= 4 && daysBetween(temps[i - 1].date, up[0].date) <= 2) return { date: addDays(up[0].date, -1), how: 'temp' };
  }
  const test = list.find(d => d.test === 'yes');
  if (test) return { date: addDays(test.date, 1), how: 'test' };
  const wet = list.filter(d => d.fluid === 'egg').at(-1);
  if (wet && list.some(d => d.fluid && d.fluid !== 'egg' && d.date > wet.date)) return { date: wet.date, how: 'fluid' };
  return null;
}
// The usual cycle: recent cycles count more, odd ones out are set aside, and with few cycles it leans on what's typical.
export function usual(lengths, typed) {
  const sane = lengths.filter(x => x >= 15 && x <= 90), m = sane.length ? middle(sane) : 0, wide = sane.length > 2 ? Math.max(8, 4.5 * middle(sane.map(x => Math.abs(x - m)))) : 32;
  const kept = sane.filter(x => Math.abs(x - m) <= wide && x < 1.65 * (sane.length > 2 ? m : typed || TYPICAL)).slice(-12), w = kept.map((_, i) => 0.9 ** (kept.length - 1 - i));
  const lean = typed ? 1.2 : 0.7, sum = w.reduce((t, x) => t + x, 0), at = (lean * (typed || TYPICAL) + kept.reduce((t, x, i) => t + x * w[i], 0)) / (lean + sum);
  const spread = Math.sqrt((4 * 2.8 ** 2 + kept.reduce((t, x, i) => t + w[i] * (x - at) ** 2, 0)) / (4 + sum));
  return { length: at, spread: spread * Math.sqrt(1 + 1 / (sum + lean)), n: kept.length, aside: lengths.length - kept.length, kept };
}
export function model(days, set, today) {
  const past = days.filter(d => d.date <= today), { list, between } = periods(past);
  const cycles = list.slice(0, -1).map((p, i) => { const next = list[i + 1].start, row = past.find(d => d.date === p.start); return { ...p, next, cycle: daysBetween(p.start, next), skip: !!row?.skip, seen: ovulation(past, p.start, next) }; });
  const own = cycles.filter(c => !c.skip), u = usual(own.map(c => c.cycle), Number(set.length) || 0);
  const gaps = own.filter(c => c.seen).map(c => daysBetween(c.seen.date, c.next)).filter(n => n >= 7 && n <= 19).slice(-12);
  const after = Number(set.after) || clamp((2 * AFTER + gaps.reduce((t, x) => t + x, 0)) / (2 + gaps.length), 9, 17);
  const done = list.filter(p => daysBetween(p.end, today) > 3 && p.days > 1).slice(-6), bleed = Math.round(done.length ? (mean(done.map(p => p.length)) * done.length + (Number(set.bleed) || PERIOD)) / (done.length + 1) : Number(set.bleed) || PERIOD);
  const out = { periods: list, between, cycles, usual: u, after, bleed, today, now: null, ahead: [] }, last = list.at(-1);
  if (!last) return out;
  const seen = ovulation(past, last.start, addDays(today, 1)), due = seen ? addDays(seen.date, Math.round(after)) : addDays(last.start, Math.round(u.length));
  const sd = seen ? { temp: 1.9, test: 2.2, fluid: 2.6 }[seen.how] : u.spread, late = Math.max(0, daysBetween(due, today));
  const stop = late > 21; // so late that guessing on would mislead
  out.now = { start: last.start, end: last.end, day: daysBetween(last.start, today) + 1, seen, due, late, stop };
  if (stop) return out;
  let start = late ? today : due;
  for (let i = 0; i < 6; i++) {
    const wide = Math.max(1, Math.round(1.28 * sd * Math.sqrt(i + 1))), ov = i || !seen ? addDays(start, -Math.round(after)) : seen.date;
    out.ahead.push({ start, lo: !i && addDays(start, -wide) < today ? (start < today ? start : today) : addDays(start, -wide), hi: addDays(start, wide), wide, ov, fertile: [addDays(ov, -5), ov] });
    start = addDays(start, Math.round(u.length * (i + 2)) - Math.round(u.length * (i + 1)));
  }
  return out;
}
// Which phase a day falls in: { phase, day, guess, peak, fertile }. guess means it was worked out, not logged.
export function phaseOn(m, date) {
  const { periods: list, now, ahead, today, bleed } = m;
  if (!list.length || date < list[0].start) return null;
  let start, end, ov, last, guess = date > today, next;
  const i = list.findLastIndex(p => p.start <= date), p = list[i];
  if (i < list.length - 1) { start = p.start; next = list[i + 1].start; last = p.end; ov = m.cycles[i].seen?.date || addDays(next, -Math.round(m.after)); if (m.cycles[i].cycle > 60) ov = ''; }
  else if (now.stop && date > now.due) return date <= today ? { phase: 'late', day: daysBetween(p.start, date) + 1, guess: false } : null;
  else {
    const j = ahead.findLastIndex(a => a.start <= date && a.start > today), a = ahead[j + 1];
    if (j >= 0) { if (!a) return null; start = ahead[j].start; last = addDays(start, bleed - 1); guess = true; ov = a.ov; next = a.start; }
    else { start = p.start; last = daysBetween(p.end, today) <= 1 && !p.over ? (p.end > addDays(start, bleed - 1) ? p.end : addDays(start, bleed - 1)) : p.end; guess ||= date > p.end; ov = now.seen?.date || (now.late ? addDays(now.due, -Math.round(m.after)) : ahead[0]?.ov); next = now.late ? now.due : ahead[0]?.start; }
  }
  const day = daysBetween(start, date) + 1, off = ov ? daysBetween(ov, date) : -99, fertile = !!ov && off >= -5 && off <= 0;
  const phase = date <= last ? 'period' : i === list.length - 1 && start === p.start && next && date >= next && date <= today ? 'late' : off > 1 ? 'luteal' : off >= -1 ? 'ovulation' : 'follicular';
  return { phase, day, guess, fertile: fertile && phase !== 'late', peak: fertile && off >= -2, left: next ? daysBetween(date, next) : null };
}
// How close it would have been: each past cycle is forecast using only the ones before it.
export function trackRecord(m, set) {
  const c = m.cycles.filter(x => !x.skip), off = c.slice(1).map((x, i) => Math.abs(x.cycle - Math.round(usual(c.slice(0, i + 1).map(y => y.cycle), Number(set.length) || 0).length))).slice(-6);
  return { n: off.length, off: off.length ? mean(off) : null };
}
// Things that tend to come back at the same point: in most cycles, and at least three times.
export function patterns(m, days) {
  const spots = { before: 'in the five days before your period', period: 'during your period', middle: 'around ovulation' }, full = m.cycles.filter(c => c.cycle <= 60).slice(-8), tally = new Map();
  for (const c of full) {
    const seen = new Set();
    for (const d of days) if (d.date >= c.start && d.date < c.next) {
      const ov = c.seen?.date || addDays(c.next, -Math.round(m.after)), at = daysBetween(d.date, c.next) <= 5 ? 'before' : d.date <= c.end ? 'period' : Math.abs(daysBetween(ov, d.date)) <= 1 ? 'middle' : '';
      if (at) for (const f of [...(d.feel || []), ...(d.mood || [])]) seen.add(f + '|' + at);
    }
    for (const k of seen) tally.set(k, (tally.get(k) || 0) + 1);
  }
  return [...tally].filter(([, n]) => n >= 3 && n / full.length >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => { const [what, at] = k.split('|'); return { what, at, n, of: full.length, text: `${what} ${spots[at]}` }; });
}
// Patterns that NHS guidance or doctors' definitions say are worth asking about. Never a diagnosis.
export function worthAsking(m) {
  const out = [], c = m.cycles.filter(x => !x.skip).slice(-6), long = m.periods.slice(-6).filter(p => p.length > 7).length, recent = m.between.filter(b => daysBetween(b.start, m.today) <= 90 && daysBetween(b.start, m.today) >= 0);
  if (long) out.push(`${long === 1 ? 'A recent period' : `${long} recent periods`} lasted more than 7 days.`);
  if (c.length >= 3 && (middle(c.map(x => x.cycle)) < 21 || middle(c.map(x => x.cycle)) > 35)) out.push(`Your cycles are usually around ${Math.round(middle(c.map(x => x.cycle)))} days. 21 to 35 is the usual range.`);
  if (c.length >= 4 && Math.max(...c.map(x => x.cycle)) - Math.min(...c.map(x => x.cycle)) > 9) out.push(`Your last ${c.length} cycles varied by ${Math.max(...c.map(x => x.cycle)) - Math.min(...c.map(x => x.cycle))} days.`);
  if (recent.length) out.push('You logged bleeding between periods.');
  if (m.now && m.now.day > 90) out.push('No period has been logged for over 90 days.');
  return out;
}
