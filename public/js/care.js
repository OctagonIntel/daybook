// Sums for medicine and symptoms. No screen here, so the tests can run it.
import { addDays, daysBetween } from './dates.js';
export const SYMPTOMS = ['Headache', 'Tired', 'Sore throat', 'Cough', 'Blocked nose', 'Fever', 'Stomach ache', 'Nausea', 'Dizzy', 'Aches'];
export const doseId = (med, date) => `dose:${med.id}:${date}`;
// A medicine counts from the day it was added until the day it was stopped. What you take "when needed" is never due.
export const dueMeds = (meds, date) => meds.filter(m => (m.from || '') <= date && (!m.until || date < m.until)).sort((a, b) => (a.when === 'needed') - (b.when === 'needed') || (a.time || '99').localeCompare(b.time || '99') || a.name.localeCompare(b.name));
// How often each symptom came up in the last n days, the most common first.
export function symptomCounts(days, to, n = 30) {
  const from = addDays(to, 1 - n), out = new Map();
  for (const d of days) if (d.date >= from && d.date <= to) for (const s of d.symptoms || []) { const o = out.get(s) || { name: s, n: 0, last: '' }; o.n++; if (d.date > o.last) o.last = d.date; out.set(s, o); }
  return [...out.values()].map(o => ({ ...o, ago: daysBetween(o.last, to) })).sort((a, b) => b.n - a.n || a.ago - b.ago || a.name.localeCompare(b.name));
}
