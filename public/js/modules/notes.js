// Notes: your own notepad. Each note has its own paper and lettering, can hold pictures, drawings and tables, saves itself, can sit on a
// day of your calendar, and can be handed over to Shared.
import { register, all, on, get, set, put, newId, remove, h, svg, ui, fmt, toast, requestRender, enabled, can, act, today } from '../core.js';
import { pad, preview, lookClass, closePad } from '../note-pad.js';
import { nameNote, plainNote, ticks, writeNote, line, picsIn, addPics, swapPics, newTable } from '../note-doc.js';
import { shrink, drawSheet } from '../pictures.js';
import * as s from '../sharing.js';
import { picture, sendPicture } from '../shared-pics.js';
import { bao, ownDrawings, asPicture } from './bao.js';

// Pictures are kept beside the note they're in. One that was taken out goes to the bin when you leave the note, and one that came back
// from the bin is put at the end of its note when you open it. New ones are left alone for a while: the note itself may still be on its way.
const picsOf = id => all('pic').filter(p => p.note === id), unused = n => { const used = new Set(picsIn(n.body)); return picsOf(n.id).filter(p => !used.has(p.id)); };
function sweep(id) {
  const n = get(id), loose = n ? unused(n).filter(p => !p.binned && Date.now() - Date.parse(p.at) > 6e5) : [], binned = new Date().toISOString();
  if (loose.length) put(...loose.map(p => ({ id: p.id, patch: { deleted: true, binned } })));
}
function gather(id) {
  const n = get(id), back = n ? unused(n).filter(p => p.binned) : [];
  if (back.length) put({ id, patch: { body: addPics(n.body, back.map(p => p.id)) } }, ...back.map(p => ({ id: p.id, patch: { binned: '' } })));
}
const go = id => { flush(); const from = ui.noteopen; ui.noteopen = id; if (from) sweep(from); if (!id) closePad(); else { sweep(id); gather(id); } requestRender(); scrollTo(0, 0); };
// Saved a moment after you stop typing, and straight away when you leave.
let wait = null, timer;
function later(id, patch) { wait = { id, patch: { ...(wait?.id === id ? wait.patch : {}), ...patch } }; clearTimeout(timer); timer = setTimeout(flush, 900); }
export function flush() { clearTimeout(timer); if (!wait) return; const { id, patch } = wait; wait = null; if (get(id)) set(id, { ...patch, at: new Date().toISOString() }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);
document.addEventListener('signed-out', () => { wait = null; closePad(); });

const addPic = (note, data) => { const id = newId('pic'); set(id, { type: 'pic', note, at: new Date().toISOString(), ...data }); return id; };
async function photo(note, file) { try { return addPic(note, await shrink(file)); } catch { toast('That picture couldn’t be opened here'); return null; } }
async function draw(note, id) { const data = await drawSheet(id && get(id)?.data); if (!data) return null; if (id) { set(id, { type: 'pic', strokes: true, data }); return id; } return addPic(note, { strokes: true, data }); }

const START = { note: '', list: writeNote({ look: {}, lines: [line('k')] }), table: writeNote({ look: {}, lines: [newTable(), line()] }) };
function begin(body = '', more = {}) { const id = newId('note'); set(id, { type: 'note', title: '', body, at: new Date().toISOString(), ...more }); return id; }
async function start(kind, more) {
  if (kind === 'draw') { const data = await drawSheet(); if (!data) return; const id = begin('', more); set(id, { body: addPics('', [addPic(id, { strokes: true, data })]) }); return go(id); }
  if (kind === 'photo') {
    const i = h('input', { type: 'file', accept: 'image/*', multiple: true });
    i.addEventListener('change', async () => { const files = [...i.files].slice(0, 10); if (!files.length) return; const id = begin('', more), got = (await Promise.all(files.map(f => photo(id, f)))).filter(Boolean); if (!got.length) return set(id, { deleted: true }); set(id, { body: addPics('', got) }); go(id); });
    return i.click();
  }
  go(begin(START[kind], more)); setTimeout(() => document.querySelector(kind === 'table' ? '.pad .notetitle' : '.pad .write')?.focus(), 60);
}
const sharing = () => enabled().some(m => m.id === 'shared');
async function share(n) {
  flush(); n = get(n.id);
  if (!s.mine() || !s.people().some(p => p.state === 'on')) { toast('Connect with someone on the Shared page first'); ui.view = 'shared'; ui.sharedopen = ''; return requestRender(); }
  // Its pictures go along under new names, so the shared note and your own never get in each other's way.
  const to = new Map(picsIn(n.body).filter(p => get(p)?.data).map(p => [p, newId('pic')])), id = crypto.randomUUID();
  if (to.size > 60) return toast('A shared note can hold 60 pictures. This one has more.');
  ui.sharing = true; requestRender();
  let done = await s.ask('save', { thing: id, kind: 'note', title: nameNote(n).slice(0, 120), body: to.size ? swapPics(n.body, to) : n.body || '', base: 0 });
  if (done && to.size) try { for (const [from, as] of to) await sendPicture(id, as, get(from)); await s.refresh(); } catch (e) { done = null; await s.ask('leave', { thing: id }); toast(`Nothing was shared: the pictures didn’t get through. ${s.explain(e)}`); }
  ui.sharing = false;
  if (!done) return requestRender();
  ui.noteopen = ''; closePad();
  remove([n.id, ...picsOf(n.id).map(p => p.id)], 'Moved to Shared. Now pick who sees it.');
  ui.view = 'shared'; ui.sharedopen = id; requestRender(); scrollTo(0, 0);
}
const pinned = n => n.date && fmt(n.date, { weekday: 'short', day: 'numeric', month: 'short' });
function box(key, title, body, pin, foot, open, pic = get) {
  const p = preview(body, pic), named = title || nameNote({ body });
  return h('li', { class: p.look.box ? `box-${p.look.box}` : '' }, h('button', { class: `notecard ${lookClass(p.look)} ${p.cover ? 'covered' : ''}`, k: 'nc' + key, onclick: open }, p.cover, h('span', { class: 'inside' }, h('span', { class: 'title' }, pin && h('span', { class: 'pin', 'aria-label': 'Pinned' }, '●'), named),
    h('span', { class: 'peek', 'aria-hidden': 'true' }, title || !p.words ? p.body : p.body.slice(1)), h('span', { class: 'when' }, foot))));
}
const card = n => { const t = ticks(n.body); return box(n.id, n.title, n.body, n.pin, [n.date && `On ${pinned(n)}`, t.all && `${t.done} of ${t.all} ticked`, !n.date && n.at && fmt(n.at.slice(0, 10), { day: 'numeric', month: 'short' })].filter(Boolean).join(' · '), () => go(n.id)); };

const empty = n => !n.title?.trim() && !plainNote(n.body).replace(/[☐☑•|\s]/g, '');
function leave(n) { flush(); const now = get(n.id); if (now && empty(now)) { const binned = new Date().toISOString(), pics = picsOf(n.id); put(...[now, ...pics].map(x => ({ id: x.id, patch: { deleted: true, ...(pics.length ? { binned } : {}) } }))); } go(''); }
function one(n) {
  const saved = wait?.id === n.id ? { ...n, ...wait.patch } : n;
  const day = h('input', { type: 'date', k: 'nd' + n.id, value: n.date || '', 'aria-label': 'Show on a day', onchange: e => { flush(); set(n.id, { date: e.target.value }); toast(e.target.value ? `You’ll find it on ${fmt(e.target.value, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Taken off the calendar'); } });
  return h('div', { class: 'page notepage' }, h('div', { class: 'notebar' }, h('button', { class: 'quiet back', onclick: () => leave(n) }, '‹ Notes'), h('span', { class: 'meta', role: 'status' }, 'Saves itself')),
    pad(n.id, saved.body || '', {
      label: 'Note', hint: 'Jot something down…', max: 60000, day: n.date || today(), stay: () => ui.view === 'notes' && ui.noteopen === n.id, change: body => later(n.id, { body }), leave: flush, title: { value: saved.title || '', change: title => later(n.id, { title }) },
      pics: { get, photo: f => photo(n.id, f), draw: id => draw(n.id, id), mine: ownDrawings, copy: d => addPic(n.id, asPicture(d)) },
      plan: can('plans.add') && ((title, date) => { if (!title) return toast('Put the cursor on a line with words first'); act('plans.add', { title: title.slice(0, 120), date }); toast(`“${title.slice(0, 40)}” is planned for ${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}`); }),
    }),
    h('div', { class: 'notefoot' }, h('div', { class: 'ondays' }, h('label', {}, h('span', {}, 'Show on a day'), day), n.date && h('button', { class: 'quiet', onclick: () => { flush(); set(n.id, { date: '' }); } }, 'Not on a day')), h('div', { class: 'row' }, h('button', { class: 'quiet', 'aria-pressed': String(!!n.pin), onclick: () => { flush(); set(n.id, { pin: !n.pin }); } }, n.pin ? 'Unpin' : 'Pin to the top'), sharing() && h('button', { class: 'quiet', disabled: !!ui.sharing, onclick: () => share(n) }, ui.sharing ? 'Sharing…' : 'Share'),
      h('button', { class: 'quiet', onclick: async () => { flush(); const x = get(n.id); try { await navigator.clipboard.writeText([x.title, plainNote(x.body)].filter(Boolean).join('\n\n')); toast('Copied'); } catch { toast('Copying isn’t allowed here'); } } }, 'Copy text'), h('button', { class: 'quiet', onclick: () => { flush(); const x = get(n.id); remove([n.id, ...picsOf(n.id).map(p => p.id)], 'Note put in the bin'); ui.noteopen = ''; if (x) closePad(); requestRender(); scrollTo(0, 0); } }, 'Delete'))));
}
const WAYS = [['note', 'Blank page', 'M6 3h9l4 4v14H6zM15 3v4h4'], ['list', 'Checklist', 'M4 6h4v4H4zM4 15h4v4H4zM12 8h8M12 17h8'], ['draw', 'Drawing', 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'], ['photo', 'Picture', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.1'], ['table', 'Table', 'M4 5h16v14H4zM4 10h16M10 5v14M15 5v14']];
const sign = d => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d }));
function view() {
  const open = ui.noteopen && get(ui.noteopen); if (open) return one(open);
  const list = [...all('note')].sort((a, b) => !!b.pin - !!a.pin || (b.at || '').localeCompare(a.at || '')), theirs = sharing() ? s.things().filter(t => t.kind === 'note') : [];
  return h('div', { class: 'page notespage' }, h('div', { class: 'bar' }, h('h2', {}, 'Notes')),
    h('div', { class: 'ways', role: 'group', 'aria-label': 'Start a new note' }, WAYS.map(([k, name, d]) => h('button', { k: 'way' + k, onclick: () => start(k) }, sign(d), h('span', {}, name)))),
    list.length ? h('ul', { class: 'notegrid' }, list.map(card)) : h('div', { class: 'emptyscene' }, bao('nap'), h('p', {}, 'A clean page and a pot of tea.'), h('p', { class: 'meta' }, 'Lists, doodles, half-ideas, that thing you’ll forget by lunch. Every note can have its own paper, lettering and pictures.')),
    theirs.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Shared with others'), h('ul', { class: 'notegrid' }, theirs.map(t => box('s' + t.id, t.title, t.body, false, t.mine ? t.with.join(', ') || 'Only you, for now' : `From ${t.owner}`, () => { ui.view = 'shared'; ui.sharedopen = t.id; requestRender(); scrollTo(0, 0); }, id => picture(t, id))))));
}
register({
  id: 'notes', name: 'Notes', about: 'A notepad with pictures, drawings, tables and your choice of paper.', view,
  // On the calendar: the notes you put on this day.
  day: date => [on('note', date).length > 0 && h('ul', { class: 'notegrid' }, on('note', date).map(n => { const c = card(n); c.firstChild.addEventListener('click', () => { ui.view = 'notes'; requestRender(); }); return c; })), h('div', { class: 'row' }, h('button', { onclick: () => { ui.view = 'notes'; start('note', { date }); } }, 'Write a note for this day'))],
  brief: date => on('note', date).map(nameNote).join(', '), urgent: date => on('note', date).length > 0,
  actions: { 'notes.list': () => all('note'), 'notes.open': id => { ui.view = 'notes'; go(id); },
    // Your own copy of a note someone shares. pics: what's in it, { id, strokes, data, w, h }.
    'notes.keep': ({ title, body, pics }) => { const id = begin('', { title }), to = new Map(pics.map(({ id: p, ...data }) => [p, addPic(id, data)])); set(id, { body: swapPics(body, to) }); return id; } },
});
