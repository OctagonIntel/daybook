// When an event happens: how long it lasts and how it comes round again. No screen here, so the tests can run it.
// An event is { date, time, end, days, repeat, every, on, nth, stop, times, skip }. days: how many it takes up. every: each so many weeks,
// say. on: weekdays, for weekly ones. nth: "the first Saturday" instead of "the 2nd". stop: the last date, or times: how often in all.
import { addDays, weekday, daysBetween, monthStart, monthEnd, addMonths, fmt } from './dates.js';

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, KINDS = ['', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
export const LONGEST = 60;
export const real = d => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const whole = (n, least, most) => (Number.isInteger(n) && n >= least && n <= most ? n : least);
// Every field, with anything odd put right. What's shared may come from someone else, and patches have to clear what no longer applies.
export function tidyWhen(p) {
  const repeat = KINDS.includes(p?.repeat) ? p.repeat : '', time = TIME.test(p.time) ? p.time : '', days = whole(p.days, 1, LONGEST), weekly = repeat === 'weekly';
  return {
    date: p.date, time, end: time && TIME.test(p.end) && (days > 1 || p.end > time) ? p.end : '', days, repeat, every: repeat && repeat !== 'weekdays' ? whole(p.every, 1, 99) : 1,
    on: weekly && Array.isArray(p.on) ? [...new Set(p.on)].filter(d => Number.isInteger(d) && d >= 0 && d <= 6).sort() : [], nth: repeat === 'monthly' && !!p.nth,
    stop: repeat && real(p.stop) && p.stop >= p.date ? p.stop : '', times: repeat && !p.stop ? whole(p.times, 0, 999) : 0, skip: repeat && Array.isArray(p.skip) ? p.skip.filter(real).slice(-400) : [],
  };
}
export const long = p => (p.days || 1) > 1;
// Birthdays and trips are there to look forward to, not to tick off.
export const canTick = p => !p.outside && !long(p) && p.repeat !== 'yearly';

const week = d => addDays(d, -((weekday(d) + 6) % 7)), every = p => p.every || 1, days = p => (p.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : p.on?.length ? p.on : [weekday(p.date)]);
const months = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7)), step = p => every(p) * (p.repeat === 'yearly' ? 12 : 1);
// Its day in a given month. The 31st becomes the last day of a shorter month, and a fifth Saturday the last one.
function inMonth(p, month) {
  const day = Number(p.date.slice(8)), end = monthEnd(month);
  if (!p.nth) return day > Number(end.slice(8)) ? end : month.slice(0, 8) + p.date.slice(8);
  const d = addDays(month, ((weekday(p.date) - weekday(month) + 7) % 7) + (Math.ceil(day / 7) - 1) * 7); return d > end ? addDays(d, -7) : d;
}
const lasts = new Map();
function lastOf(p) {
  if (p.stop || !p.times) return p.stop || '';
  const key = [p.date, p.repeat, every(p), p.on, p.nth, p.times].join('|'); if (lasts.has(key)) return lasts.get(key);
  let last = p.date;
  if (p.repeat === 'daily') last = addDays(p.date, every(p) * (p.times - 1));
  else if (p.repeat === 'monthly' || p.repeat === 'yearly') last = inMonth(p, addMonths(p.date, step(p) * (p.times - 1)));
  else if (p.times > 1) { // what's left of the first week, then whole weeks
    const w = week(p.date), on = days(p).map(d => (d + 6) % 7).sort((a, b) => a - b), rest = on.filter(o => o > daysBetween(w, p.date)), n = p.times - 1 - rest.length, by = p.repeat === 'weekly' ? every(p) : 1;
    last = n <= 0 ? addDays(w, rest[p.times - 2]) : addDays(w, 7 * by * Math.ceil(n / on.length) + on[(n - 1) % on.length]);
  }
  if (lasts.size > 500) lasts.clear(); lasts.set(key, last); return last;
}
function regular(p, d) {
  if (d <= p.date) return d === p.date;
  if (p.repeat === 'daily') return daysBetween(p.date, d) % every(p) === 0;
  if (p.repeat === 'weekdays') return days(p).includes(weekday(d));
  if (p.repeat === 'weekly') return days(p).includes(weekday(d)) && (daysBetween(week(p.date), week(d)) / 7) % every(p) === 0;
  return (p.repeat === 'monthly' || p.repeat === 'yearly') && months(p.date, d) % step(p) === 0 && d === inMonth(p, monthStart(d));
}
// Whether it begins on this day.
export function begins(p, d) { if (!regular(p, d) || p.skip?.includes(d)) return false; const last = p.repeat && lastOf(p); return !last || d <= last; }
// The day it began, if it's going on today. Otherwise ''.
export function began(p, d) {
  if (!p.repeat) { const n = daysBetween(p.date, d); return n >= 0 && n < (p.days || 1) ? p.date : ''; }
  for (let i = 0; i < (p.days || 1); i++) { const s = addDays(d, -i); if (begins(p, s)) return s; }
  return '';
}
export function next(p, from, within = 800) { if (!p.repeat) return p.date >= from ? p.date : ''; for (let i = 0; i < within; i++) { const d = addDays(from, i); if (begins(p, d)) return d; } return ''; }

// ---------- changing one that comes round ----------
// What's left of the old one when this day goes its own way, or everything from this day on does.
export const without = (p, d) => ({ skip: [...(p.skip || []), d].slice(-400) });
export const upTo = (p, d) => ({ stop: addDays(d, -1), times: 0 });
// How many of a counted series are still to come on and after this day.
export function timesLeft(p, d) { if (!p.times) return 0; let n = 0; for (let x = p.date; x < d; x = addDays(x, 1)) if (regular(p, x)) n++; return Math.max(1, p.times - n); }
// All of them, changed while looking at the one on "at". Its first day moves along by as much as that one did.
export function moveAll(p, at, when) {
  if (!when.repeat) return { ...when, skip: [] };
  const by = daysBetween(at, when.date), several = when.repeat === 'weekly' && when.on.length > 1 && weekday(p.date) !== weekday(at);
  const date = several ? p.date : addDays(p.date, by);
  return first({ ...when, date, skip: several ? p.skip || [] : (p.skip || []).map(d => addDays(d, by)) });
}
// A weekly one starts on the first of its days.
export function first(p) { if (p.repeat !== 'weekly' || !p.on?.length) return p; let date = p.date; while (!p.on.includes(weekday(date))) date = addDays(date, 1); return { ...p, date }; }

// ---------- in words ----------
const list = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), dayName = (n, style) => fmt(addDays('2024-01-07', n), { weekday: style });
const NTH = ['first', 'second', 'third', 'fourth', 'last'];
export const nthName = d => `the ${NTH[Math.ceil(Number(d.slice(8)) / 7) - 1]} ${fmt(d, { weekday: 'long' })}`;
export function inWords(p) {
  if (!p.repeat) return '';
  const n = every(p), each = w => (n > 1 ? `Every ${n} ${w}s` : `Every ${w}`), d = { day: 'numeric', month: 'long' };
  const say = { daily: () => each('day'), weekdays: () => 'Every weekday', weekly: () => `${each('week')} on ${list(days(p).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(x => dayName(x, days(p).length > 1 ? 'short' : 'long')))}`, monthly: () => `${each('month')} on ${p.nth ? nthName(p.date) : `day ${Number(p.date.slice(8))}`}`, yearly: () => `${each('year')} on ${fmt(p.date, d)}` }[p.repeat]();
  return say + (p.stop ? `, until ${fmt(p.stop, { ...d, year: 'numeric' })}` : p.times ? `, ${p.times} times` : '');
}
// For Google Calendar's own form.
const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export function rule(p) {
  if (!p.repeat) return '';
  const nth = Math.ceil(Number(p.date.slice(8)) / 7), by = p.repeat === 'weekdays' || (p.repeat === 'weekly' && p.on?.length) ? `;BYDAY=${days(p).map(d => BY[d])}` : p.nth ? `;BYDAY=${nth > 4 ? -1 : nth}${BY[weekday(p.date)]}` : '';
  return `RRULE:FREQ=${{ daily: 'DAILY', weekdays: 'WEEKLY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[p.repeat]}${every(p) > 1 ? `;INTERVAL=${every(p)}` : ''}${by}${p.stop ? `;UNTIL=${p.stop.replaceAll('-', '')}T235959Z` : p.times ? `;COUNT=${p.times}` : ''}`;
}
