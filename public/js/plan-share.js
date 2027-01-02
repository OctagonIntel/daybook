// How a shared plan is written down. It may come from someone else, so only well-formed ones get through.
import { tidyWhen, real } from './plan-dates.js';

export function readPlan(text) {
  let p; try { p = JSON.parse(text); } catch { return null; }
  return p && real(p.date) ? tidyWhen(p) : null;
}
// Only what differs from a plain plan, so an app that hasn't updated yet still understands the rest.
const PLAIN = { end: '', days: 1, every: 1, on: '', nth: false, stop: '', times: 0 };
export const writePlan = p => JSON.stringify(Object.fromEntries(Object.entries(tidyWhen(p)).filter(([k, v]) => !(k in PLAIN) || String(v) !== String(PLAIN[k]))));
