import { nameNote, writeNote, readNote, line, picsIn } from './note-doc.js';
import { readPlan } from './plan-share.js';

// A copy behind a password. The password is stretched many times over, so guessing is slow, and the file can't be changed unnoticed.
const ROUNDS = 600000, b64 = b => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const keyFrom = async (pass, salt, rounds) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
export async function lockCopy(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return JSON.stringify({ daybook: 'locked', rounds: ROUNDS, salt: b64(salt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt, ROUNDS), new TextEncoder().encode(text))) });
}
export const isLocked = text => { try { return JSON.parse(text)?.daybook === 'locked'; } catch { return false; } };
export async function openCopy(text, pass) {
  const f = JSON.parse(text);
  if (!(f.rounds >= 1000 && f.rounds <= 5e6)) throw new Error('That file isn’t a Little Dumpling copy.');
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, await keyFrom(pass, un64(f.salt), f.rounds), un64(f.data))); } catch { throw new Error('That password doesn’t open this copy.'); }
}
// Shared things come back as your own notes and plans, and only if the shared one is gone: restoring never changes anything for other people.
export function fromShared(list, stillThere = () => false) {
  const out = [], str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  for (const t of Array.isArray(list) ? list.slice(0, 2000) : []) {
    if (!t || typeof t !== 'object' || !/^[0-9a-f-]{36}$/.test(t.id) || stillThere(t.id)) continue;
    const title = str(t.title, 120), at = str(t.at, 40);
    if (t.kind === 'plan') { const p = readPlan(t.body); if (p) out.push({ id: 'plan:from' + t.id, type: 'plan', goal: '', title, ...p }); }
    else if (t.kind === 'list') out.push({ id: 'note:from' + t.id, type: 'note', title, at, body: writeNote({ look: {}, lines: (Array.isArray(t.entries) ? t.entries.slice(0, 300) : []).map(e => line(e?.got ? 'x' : 'k', [[str(e?.text, 200), '']])) }) });
    else if (t.kind === 'note') {
      const note = 'note:from' + t.id, body = writeNote(readNote(str(t.body, 60000))), used = new Set(picsIn(body)), size = n => (Number.isFinite(n) ? n : undefined);
      out.push({ id: note, type: 'note', title, at, body }, ...(Array.isArray(t.pics) ? t.pics.slice(0, 60) : []).filter(p => used.has(p?.id) && typeof p.data === 'string' && p.data.length <= 95000).map(p => ({ id: p.id, type: 'pic', note, at, strokes: !!p.strokes, data: p.data, w: size(p.w), h: size(p.h) })));
    }
  }
  return out;
}

// Reading a saved copy back in, and what counts as something you deleted. No screen here, so the tests can run it.
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
// A file could be anything: only well-formed records get through, within the same limits as the database.
export function readCopy(text, stillThere) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('That file isn’t a Little Dumpling copy.'); }
  if (!Array.isArray(file?.records) || file.records.length > 200000) throw new Error('That file isn’t a Little Dumpling copy.');
  const good = file.records.filter(r => r && typeof r === 'object' && !Array.isArray(r) && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 300 && !BAD.has(r.id) && typeof r.type === 'string' && JSON.stringify(r).length < 99000);
  const own = good.length;
  good.push(...fromShared(file.shared, stillThere));
  if (!good.length) throw new Error('There’s nothing in that copy.');
  return { at: typeof file.exported === 'string' ? file.exported.slice(0, 10) : '', records: good, skipped: Math.max(0, file.records.length - own) };
}
// What restoring would do. Things made since the copy are left alone, and nothing is ever deleted by restoring.
export function compare(records, now) {
  const add = [], change = [];
  for (const { id, ...data } of records) {
    if (data.deleted) continue;
    const old = now(id);
    if (old?.moved) continue; // it lives on as a shared plan
    if (!old || old.deleted) add.push({ id, patch: { ...data, deleted: false } });
    else if (Object.keys(data).some(k => JSON.stringify(data[k]) !== JSON.stringify(old[k]))) change.push({ id, patch: data });
  }
  return { add, change };
}

const KINDS = { plan: 'Plan', note: 'Note', pic: 'Picture', journey: 'Goal', goal: 'Target', step: 'Goal step', recipe: 'Recipe', drawing: 'Drawing', food: 'Food', workout: 'Training', study: 'Study' };
const nameOf = r => (r.type === 'note' ? (r.title || r.body) && nameNote(r) : '') || (r.type === 'pic' && r.data ? (r.strokes ? 'A drawing from a note' : 'A picture from a note') : '') || r.title || r.name || (r.type === 'workout' && r.kind) || (r.type === 'study' && r.minutes ? `${r.minutes} minutes` : '');
// Deleted things, newest first. What went together (a goal and its steps) comes back together.
export function bin(records) {
  const groups = new Map();
  for (const r of records) if (r.deleted && !r.moved && KINDS[r.type] && nameOf(r)) { const k = r.binned || r.id; groups.set(k, [...(groups.get(k) || []), r]); }
  const order = Object.keys(KINDS);
  return [...groups.values()].map(l => { l.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)); return { name: nameOf(l[0]), kind: KINDS[l[0].type], at: l[0].binned || '', ids: l.map(r => r.id) }; }).sort((a, b) => b.at.localeCompare(a.at));
}
// Emptying blanks every field, so the words themselves leave the database as well.
export const wipe = (ids, now) => ids.map(id => ({ id, patch: Object.fromEntries(Object.keys(now(id)).filter(k => !['id', 'type', 'deleted'].includes(k)).map(k => [k, ''])) }));
