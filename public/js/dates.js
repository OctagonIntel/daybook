// ---------- dates ('YYYY-MM-DD' strings throughout) ----------
const utc = s => new Date(s + 'T00:00:00Z');
const str = d => d.toISOString().slice(0, 10);
export const today = () => {
  const d = new Date();
  return str(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
};
export const addDays = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return str(d); };
export const weekday = s => utc(s).getUTCDay();
// Setting up a date format is slow and a calendar needs hundreds, so each one is made once and kept.
const formats = new Map();
export const fmt = (s, opts) => {
  const key = JSON.stringify(opts);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }));
  return formats.get(key).format(utc(s));
};
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const range = (a, b) => Array.from({ length: Math.max(0, daysBetween(a, b) + 1) }, (_, i) => addDays(a, i));
export const monthStart = s => s.slice(0, 8) + '01';
export const addMonths = (s, n) => { const d = utc(monthStart(s)); d.setUTCMonth(d.getUTCMonth() + n); return str(d); };
// The same date some months away, or '' when that month has no such day.
export const sameDay = (s, n) => { const d = addMonths(s, n).slice(0, 8) + s.slice(8); return Number.isNaN(Date.parse(d + 'T00:00:00Z')) || new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d ? '' : d; };
export const monthEnd = s => addDays(addMonths(s, 1), -1);
