// How a shared plan is written down. It may come from someone else, so only well-formed ones get through.
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, REPEAT = ['', 'daily', 'weekdays', 'weekly', 'monthly'];
const real = d => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
export function readPlan(text) {
  let p; try { p = JSON.parse(text); } catch { return null; }
  if (!p || !real(p.date)) return null;
  return { date: p.date, time: TIME.test(p.time) ? p.time : '', repeat: REPEAT.includes(p.repeat) ? p.repeat : '', skip: Array.isArray(p.skip) ? p.skip.filter(real).slice(0, 400) : [] };
}
export const writePlan = p => JSON.stringify({ date: p.date, time: p.time || '', repeat: p.repeat || '', skip: p.skip || [] });
