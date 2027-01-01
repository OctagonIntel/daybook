// ---------- dates ('YYYY-MM-DD' strings throughout) ----------
const utc = s => new Date(s + 'T00:00:00Z');
const str = d => d.toISOString().slice(0, 10);
export const today = () => {
  const d = new Date();
  return str(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
};
export const addDays = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return str(d); };
export const weekday = s => utc(s).getUTCDay();
export const fmt = (s, opts) => utc(s).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const range = (a, b) => Array.from({ length: Math.max(0, daysBetween(a, b) + 1) }, (_, i) => addDays(a, i));
export const monthStart = s => s.slice(0, 8) + '01';
export const addMonths = (s, n) => { const d = utc(monthStart(s)); d.setUTCMonth(d.getUTCMonth() + n); return str(d); };
export const monthEnd = s => addDays(addMonths(s, 1), -1);
