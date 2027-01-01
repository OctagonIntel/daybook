// Reading a saved copy back in, and what counts as something you deleted. No screen here, so the tests can run it.
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
// A file could be anything: only well-formed records get through, within the same limits as the database.
export function readCopy(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('That file isn’t a Daybook copy.'); }
  if (!Array.isArray(file?.records) || file.records.length > 200000) throw new Error('That file isn’t a Daybook copy.');
  const good = file.records.filter(r => r && typeof r === 'object' && !Array.isArray(r) && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 300 && !BAD.has(r.id) && typeof r.type === 'string' && JSON.stringify(r).length < 99000);
  if (!good.length) throw new Error('There’s nothing in that copy.');
  return { at: typeof file.exported === 'string' ? file.exported.slice(0, 10) : '', records: good, skipped: file.records.length - good.length };
}
// What restoring would do. Things made since the copy are left alone, and nothing is ever deleted by restoring.
export function compare(records, now) {
  const add = [], change = [];
  for (const { id, ...data } of records) {
    if (data.deleted) continue;
    const old = now(id);
    if (!old || old.deleted) add.push({ id, patch: { ...data, deleted: false } });
    else if (Object.keys(data).some(k => JSON.stringify(data[k]) !== JSON.stringify(old[k]))) change.push({ id, patch: data });
  }
  return { add, change };
}

const KINDS = { plan: 'Plan', journey: 'Goal', goal: 'Target', step: 'Goal step', recipe: 'Recipe', drawing: 'Drawing', food: 'Food', workout: 'Training', study: 'Study' };
const nameOf = r => r.title || r.name || (r.type === 'workout' && r.kind) || (r.type === 'study' && r.minutes ? `${r.minutes} minutes` : '');
// Deleted things, newest first. What went together (a goal and its steps) comes back together.
export function bin(records) {
  const groups = new Map();
  for (const r of records) if (r.deleted && KINDS[r.type] && nameOf(r)) { const k = r.binned || r.id; groups.set(k, [...(groups.get(k) || []), r]); }
  const order = Object.keys(KINDS);
  return [...groups.values()].map(l => { l.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)); return { name: nameOf(l[0]), kind: KINDS[l[0].type], at: l[0].binned || '', ids: l.map(r => r.id) }; }).sort((a, b) => b.at.localeCompare(a.at));
}
// Emptying blanks every field, so the words themselves leave the database as well.
export const wipe = (ids, now) => ids.map(id => ({ id, patch: Object.fromEntries(Object.keys(now(id)).filter(k => !['id', 'type', 'deleted'].includes(k)).map(k => [k, ''])) }));
