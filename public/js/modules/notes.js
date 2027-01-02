// Notes: your own notepad. Each note has its own paper and lettering, can hold pictures, drawings and tables, saves itself, can sit on a
// day of your calendar, and can be handed over to Shared.
import { TINTS } from '../tints.js';
import { register, all, on, get, set, put, newId, remove, h, svg, ui, fmt, toast, requestRender, enabled, can, act, today, settle } from '../core.js';
import { pad, preview, lookClass, closePad } from '../note-pad.js';
import { nameNote, plainNote, ticks, writeNote, line, picsIn, addPics, swapPics, newTable } from '../note-doc.js';
import { shrink, drawSheet } from '../pictures.js';
import * as s from '../sharing.js';
import { picture, sendPicture } from '../shared-pics.js';
import { bao, ownDrawings, asPicture } from './bao.js';
import { withNote, openPlan } from './plans.js';
import { next } from '../plan-dates.js';
import { bellsFor } from '../remind-plan.js';
import { arrange } from '../drag.js';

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
function box(key, title, body, pin, foot, open, pic = get, more = {}) {
  const p = preview(body, pic), named = title || nameNote({ body });
  return h('li', { class: p.look.box ? `box-${p.look.box}` : '' }, h('button', { class: `notecard ${lookClass(p.look)} ${p.cover ? 'covered' : ''}`, k: 'nc' + key, onclick: open, ...more }, p.cover, h('span', { class: 'inside' }, h('span', { class: 'title' }, pin && h('span', { class: 'pin', 'aria-label': 'Pinned' }, '●'), named),
    h('span', { class: 'peek', 'aria-hidden': 'true' }, title || !p.words ? p.body : p.body.slice(1)), h('span', { class: 'when' }, foot))));
}
// ---------- folders ----------
const folders = () => [...all('folder')].sort((a, b) => a.title.localeCompare(b.title)), here = () => (ui.notefolder && get(ui.notefolder) ? { folder: ui.notefolder } : {});
const chosen = id => () => { ui.notefolder = id; ui.folderedit = ''; requestRender(); };
function folderForm(f) {
  const name = h('input', { k: 'fname' + (f?.id || ''), required: true, maxlength: 40, 'aria-label': 'Name of the folder', placeholder: 'e.g. Recipes to try', value: f?.title || '' }), shut = () => { settle(name); ui.folderedit = ''; ui.foldertint = undefined; requestRender(); }, tint = ui.foldertint ?? f?.tint ?? '';
  return h('form', { class: 'folderform', onsubmit: e => {
    e.preventDefault(); const title = name.value.trim(); if (!title) return; const id = f?.id || newId('folder'), put1 = ui.notesel?.length && ui.notemove ? ui.notesel : [];
    put({ id, patch: { type: 'folder', title, tint } }, ...put1.map(n => ({ id: n, patch: { folder: id } }))); if (put1.length) { ui.notesel = null; ui.notemove = false; toast(`Moved to ${title}`); } else ui.notefolder = id; shut();
  } }, h('div', { class: 'row add' }, name, h('button', { class: 'primary' }, f ? 'Save' : 'Make it'), h('button', { type: 'button', class: 'quiet', onclick: shut }, 'Cancel')),
    h('div', { class: 'evtints', role: 'group', 'aria-label': 'Colour' }, TINTS.map(([t, l]) => h('button', { type: 'button', k: 'ft' + t, class: `tint-${t || 'none'}`, 'aria-label': l, title: l, 'aria-pressed': String(tint === t), onclick: () => { ui.foldertint = t; requestRender(); } }))),
    f && h('div', { class: 'row' }, h('button', { type: 'button', class: 'danger', onclick: () => { shut(); ui.notefolder = ''; remove([f.id], `${f.title} is gone. Its notes are still here.`); } }, 'Delete the folder'), h('span', { class: 'meta' }, 'The notes in it stay.')));
}
const folderChip = (f, run, pressed, count) => h('button', { type: 'button', k: 'folder' + f.id, class: `tint-${f.tint || 'none'} folderchip`, 'aria-pressed': pressed === undefined ? null : String(pressed), onclick: run }, f.title, count !== undefined && h('span', { class: 'meta' }, String(count)));

// ---------- choosing several ----------
const toBin = ids => { remove(ids.flatMap(id => [id, ...picsOf(id).map(p => p.id)]), ids.length === 1 ? 'Note put in the bin' : `${ids.length} notes put in the bin`); };
function choose(id) { const l = ui.notesel || []; ui.notesel = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; requestRender(); }
// Holding a card starts choosing, as in a photo album.
// Letting go counts as a tap in some browsers, which would undo it again, so that one is ignored.
let justHeld = false;
addEventListener('pointerdown', () => { justHeld = false; }, true);
addEventListener('click', e => { if (justHeld) { justHeld = false; e.preventDefault(); e.stopPropagation(); } }, true);
function hold(id) {
  let timer, x, y; const stop = () => clearTimeout(timer);
  return { onpointerdown: e => { if (ui.notesel || e.button) return; [x, y] = [e.clientX, e.clientY]; timer = setTimeout(() => { navigator.vibrate?.(15); justHeld = true; choose(id); }, 450); }, onpointermove: e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) stop(); }, onpointerup: stop, onpointercancel: stop, onpointerleave: stop, oncontextmenu: e => { if (e.pointerType !== 'mouse') e.preventDefault(); } };
}
// Deleting shared ones asks first: there is no bin for those.
async function endShared(things) {
  ui.sharing = true; requestRender(); let n = 0;
  for (const t of things) if (await s.ask('leave', { thing: t.id }) !== undefined) { s.setDraft(t.id, null); n++; }
  ui.sharing = false; if (n === things.length) toast(n === 1 ? 'The shared note is gone from your list' : `${n} shared notes are gone from your list`); requestRender();
}
// Your own order: whoever was moved keeps its place, and new notes still come first.
const rank = n => n.place || Date.parse(n.at) || 0, ordered = ids => { const top = Math.max(...ids.map(id => rank(get(id)))); put(...ids.map((id, i) => ({ id, patch: { place: top - i } }))); };
function choosing(list, theirs) {
  const every = ui.notesel, ids = every.filter(id => get(id)), shared = theirs.filter(t => every.includes('sh:' + t.id)), n = every.length, allOn = ids.length === list.length && n > 0, pins = ids.every(id => get(id).pin), end = () => { ui.notesel = null; ui.notesure = false; ui.notemove = false; ui.folderedit = ''; requestRender(); };
  const to = (folder, name) => { put(...ids.map(id => ({ id, patch: { folder } }))); end(); toast(name ? `Moved to ${name}` : 'Taken out of the folder'); };
  return h('div', { class: 'selbar', role: 'region', 'aria-label': 'Chosen notes' }, h('div', { class: 'row' }, h('strong', { role: 'status' }, n ? `${n} chosen` : 'Tap the notes you want'), h('button', { class: 'quiet', k: 'selall', onclick: () => { ui.notesel = allOn ? [] : list.map(x => x.id); requestRender(); } }, allOn ? 'None' : 'All'), h('button', { class: 'quiet', k: 'selend', onclick: end }, 'Done')),
    ui.notesure && shared.length > 0 ? h('div', { class: 'sureend', role: 'alertdialog', 'aria-label': 'Delete shared notes?' }, h('p', {}, [shared.filter(t => t.mine).length && `${shared.filter(t => t.mine).map(t => `“${t.title}”`).join(', ')} will be deleted for everyone. This can’t be undone.`, shared.filter(t => !t.mine).length && `${shared.filter(t => !t.mine).map(t => `“${t.title}”`).join(', ')} leaves your list. The person who shared it keeps it.`, ids.length && `Your own ${ids.length === 1 ? 'note goes' : `${ids.length} notes go`} to the bin.`].filter(Boolean).join(' ')),
      h('div', { class: 'row' }, h('button', { class: 'danger', k: 'selsure', disabled: !!ui.sharing, onclick: () => { end(); if (ids.length) toBin(ids); endShared(shared); } }, 'Delete'), h('button', { onclick: () => { ui.notesure = false; requestRender(); } }, 'Keep them'))) : h('div', { class: 'row' }, h('button', { disabled: !ids.length, 'aria-expanded': String(!!ui.notemove), k: 'selmove', onclick: () => { ui.notemove = !ui.notemove; ui.folderedit = ''; requestRender(); } }, 'Move to…'), h('button', { disabled: !ids.length, k: 'selpin', onclick: () => { put(...ids.map(id => ({ id, patch: { pin: !pins } }))); end(); } }, ids.length && pins ? 'Unpin' : 'Pin'), h('button', { disabled: !n, class: 'danger', k: 'seldel', onclick: () => { if (shared.length) { ui.notesure = true; return requestRender(); } end(); toBin(ids); } }, 'Delete')),
    ids.length > 0 && ui.notemove && (ui.folderedit === 'new' ? folderForm() : h('div', { class: 'chips' }, folders().map(f => folderChip(f, () => to(f.id, f.title))), ids.some(id => get(get(id).folder)) && h('button', { onclick: () => to('') }, 'No folder'), h('button', { k: 'foldernew', onclick: () => { ui.folderedit = 'new'; requestRender(); } }, '+ New folder'))));
}
const card = (n, page) => { const t = ticks(n.body); return box(n.id, n.title, n.body, n.pin, [n.date && `On ${pinned(n)}`, t.all && `${t.done} of ${t.all} ticked`, !n.date && n.at && fmt(n.at.slice(0, 10), { day: 'numeric', month: 'short' })].filter(Boolean).join(' · '), () => (page && ui.notesel ? choose(n.id) : go(n.id)), get, page ? { oncontextmenu: e => { if (e.pointerType !== 'mouse') e.preventDefault(); }, onpointerdown: e => { if (ui.notesel) return; const li = e.currentTarget.parentElement; li.dataset.id = n.id; for (const [i, x] of [...li.parentElement.children].entries()) x.dataset.id = page[i].id;
  arrange(e, li, { held: () => choose(n.id), done: ordered, over: { on: '.folderchip, [data-k=folderall]', drop: to => { const f = to.dataset.k === 'folderall' ? '' : to.dataset.k.slice(6), old = n.folder || ''; if (f === old) return requestRender(); set(n.id, { folder: f }); toast(f ? `Moved to ${get(f).title}` : 'Taken out of its folder', () => set(n.id, { folder: old })); } } }); }, 'aria-pressed': ui.notesel ? String(ui.notesel.includes(n.id)) : null } : {}); };

const empty = n => !n.title?.trim() && !plainNote(n.body).replace(/[☐☑•|\s]/g, '');
function leave(n) { flush(); const now = get(n.id); if (now && empty(now)) { const binned = new Date().toISOString(), pics = picsOf(n.id); put(...[now, ...pics].map(x => ({ id: x.id, patch: { deleted: true, ...(pics.length ? { binned } : {}) } }))); } go(''); }
const bin = id => { flush(); ui.noteopen = ''; closePad(); toBin([id]); requestRender(); scrollTo(0, 0); };
function one(n) {
  const saved = wait?.id === n.id ? { ...n, ...wait.patch } : n;
  const day = h('input', { type: 'date', k: 'nd' + n.id, value: n.date || '', 'aria-label': 'Show on a day', onchange: e => { flush(); set(n.id, { date: e.target.value }); toast(e.target.value ? `You’ll find it on ${fmt(e.target.value, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Taken off the calendar'); } });
  return h('div', { class: 'page notepage' }, h('div', { class: 'notebar' }, h('button', { class: 'quiet back', onclick: () => leave(n) }, '‹ Notes'), h('span', { class: 'meta', role: 'status' }, 'Saves itself'),
      h('button', { class: 'quiet binner', 'aria-label': 'Delete this note', title: 'Delete', onclick: () => bin(n.id) }, sign('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.500 11v5')), h('button', { class: 'quiet doner', onmousedown: e => e.preventDefault(), onclick: () => document.activeElement?.blur() }, 'Done')),
    pad(n.id, saved.body || '', {
      label: 'Note', hint: 'Jot something down…', max: 60000, day: n.date || today(), stay: () => ui.view === 'notes' && ui.noteopen === n.id, change: body => later(n.id, { body }), leave: flush, title: { value: saved.title || '', change: title => later(n.id, { title }) },
      pics: { get, photo: f => photo(n.id, f), draw: id => draw(n.id, id), mine: ownDrawings, copy: d => addPic(n.id, asPicture(d)) },
      plan: can('plans.add') && ((title, date) => { if (!title) return toast('Put the cursor on a line with words first'); act('plans.add', { title: title.slice(0, 120), date }); toast(`“${title.slice(0, 40)}” is planned for ${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}`); }),
    }),
    h('div', { class: 'notefoot' }, h('div', { class: 'ondays' }, h('label', {}, h('span', {}, 'Show on a day'), day), n.date && h('button', { class: 'quiet', onclick: () => { flush(); set(n.id, { date: '' }); } }, 'Not on a day'), n.date && h('select', { k: 'nb' + n.id, 'aria-label': 'Remind me of this note', value: n.bell || '', onchange: e => { flush(); set(n.id, { bell: e.target.value }); } }, h('option', { value: '' }, 'No reminder'), bellsFor(false).map(([b, l]) => h('option', { value: b }, l)))),
      can('plans.add') && withNote(n.id).length > 0 && h('div', { class: 'ondays' }, h('span', {}, 'Belongs to'), withNote(n.id).slice(0, 5).map(p => h('button', { k: 'of' + p.id, onclick: () => openPlan(p, next(p, today()) || p.date) }, p.title))),
      folders().length > 0 && h('label', { class: 'ondays' }, h('span', {}, 'Folder'), h('select', { k: 'nf' + n.id, value: get(n.folder) ? n.folder : '', onchange: e => { flush(); set(n.id, { folder: e.target.value }); } }, h('option', { value: '' }, 'None'), folders().map(f => h('option', { value: f.id }, f.title)))), h('div', { class: 'row' }, h('button', { class: 'quiet', 'aria-pressed': String(!!n.pin), onclick: () => { flush(); set(n.id, { pin: !n.pin }); } }, n.pin ? 'Unpin' : 'Pin to the top'), sharing() && h('button', { class: 'quiet', disabled: !!ui.sharing, onclick: () => share(n) }, ui.sharing ? 'Sharing…' : 'Share'),
      h('button', { class: 'quiet', onclick: async () => { flush(); const x = get(n.id); try { await navigator.clipboard.writeText([x.title, plainNote(x.body)].filter(Boolean).join('\n\n')); toast('Copied'); } catch { toast('Copying isn’t allowed here'); } } }, 'Copy text'))));
}
const WAYS = [['note', 'Blank page', 'M6 3h9l4 4v14H6zM15 3v4h4'], ['list', 'Checklist', 'M4 6h4v4H4zM4 15h4v4H4zM12 8h8M12 17h8'], ['draw', 'Drawing', 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'], ['photo', 'Picture', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.1'], ['table', 'Table', 'M4 5h16v14H4zM4 10h16M10 5v14M15 5v14']];
const sign = d => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d }));
function view() {
  const open = ui.noteopen && get(ui.noteopen); if (open) return one(open);
  const every = [...all('note')].sort((a, b) => !!b.pin - !!a.pin || rank(b) - rank(a)), theirs = sharing() ? s.things().filter(t => t.kind === 'note') : [];
  const inside = ui.notefolder && get(ui.notefolder), list = inside ? every.filter(n => n.folder === inside.id) : every; if (ui.notesel) ui.notesel = ui.notesel.filter(id => list.some(n => n.id === id) || theirs.some(t => 'sh:' + t.id === id));
  return h('div', { class: 'page notespage' }, h('div', { class: 'bar' }, h('h2', {}, 'Notes'), list.length > 1 && !ui.notesel && list.some(n => n.place) && h('button', { class: 'quiet', k: 'newest', onclick: () => { const old = list.filter(n => n.place).map(n => ({ id: n.id, patch: { place: n.place } })); put(...old.map(o => ({ id: o.id, patch: { place: 0 } }))); toast('Newest first again', () => put(...old)); } }, 'Newest first'), list.length + theirs.length > 0 && !ui.notesel && h('button', { k: 'select', onclick: () => { ui.notesel = []; requestRender(); } }, 'Select')),
    ui.notesel ? choosing(list, theirs) : h('div', { class: 'ways', role: 'group', 'aria-label': 'Start a new note' }, WAYS.map(([k, name, d]) => h('button', { k: 'way' + k, onclick: () => start(k, here()) }, sign(d), h('span', {}, name)))),
    !ui.notesel && (every.length > 0 || folders().length > 0) && h('div', { class: 'folders' }, h('div', { class: 'chips', role: 'group', 'aria-label': 'Folders' }, folders().length > 0 && h('button', { k: 'folderall', 'aria-pressed': String(!inside), onclick: chosen('') }, 'All notes', h('span', { class: 'meta' }, String(every.length))), folders().map(f => folderChip(f, chosen(f.id), inside?.id === f.id, every.filter(n => n.folder === f.id).length)),
      h('button', { class: 'quiet', k: 'foldernew', onclick: () => { ui.folderedit = 'new'; requestRender(); } }, '+ Folder'), inside && h('button', { class: 'quiet', k: 'folderedit', onclick: () => { ui.folderedit = inside.id; requestRender(); } }, 'Edit folder')), ui.folderedit && folderForm(ui.folderedit === inside?.id ? inside : undefined)),
    list.length ? h('ul', { class: 'notegrid' + (ui.notesel ? ' choosing' : '') }, list.map(n => card(n, list))) : inside ? h('p', { class: 'meta' }, 'Nothing in here yet. A new note you start now goes in this folder, or choose some under All notes and move them.') : h('div', { class: 'emptyscene' }, bao('nap'), h('p', {}, 'A clean page and a pot of tea.'), h('p', { class: 'meta' }, 'Lists, doodles, half-ideas, that thing you’ll forget by lunch. Every note can have its own paper, lettering and pictures.')),
    theirs.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Shared with others'), h('ul', { class: 'notegrid' + (ui.notesel ? ' choosing' : '') }, theirs.map(t => box('s' + t.id, t.title, t.body, false, t.mine ? t.with.join(', ') || 'Only you, for now' : `From ${t.owner}`, () => { if (ui.notesel) return choose('sh:' + t.id); ui.view = 'shared'; ui.sharedopen = t.id; requestRender(); scrollTo(0, 0); }, id => picture(t, id), { ...hold('sh:' + t.id), 'aria-pressed': ui.notesel ? String(ui.notesel.includes('sh:' + t.id)) : null })))));
}
register({
  id: 'notes', name: 'Notes', about: 'A notepad with pictures, drawings, tables and your choice of paper.', view,
  // On the calendar: the notes you put on this day.
  day: date => [on('note', date).length > 0 && h('ul', { class: 'notegrid' }, on('note', date).map(n => { const c = card(n, false); c.firstChild.addEventListener('click', () => { ui.view = 'notes'; requestRender(); }); return c; })), h('div', { class: 'row' }, h('button', { onclick: () => { ui.view = 'notes'; start('note', { date }); } }, 'Write a note for this day'))],
  brief: date => on('note', date).map(nameNote).join(', '), urgent: date => on('note', date).length > 0,
  actions: { 'notes.list': () => all('note'), 'notes.name': nameNote, 'notes.make': title => { const id = newId('note'); set(id, { type: 'note', title: title.slice(0, 120), body: '', at: new Date().toISOString() }); return id; }, 'notes.new': () => { ui.view = 'notes'; go(begin()); }, 'notes.open': id => { ui.view = 'notes'; go(id); },
    // Your own copy of a note someone shares. pics: what's in it, { id, strokes, data, w, h }.
    'notes.keep': ({ title, body, pics }) => { const id = begin('', { title }), to = new Map(pics.map(({ id: p, ...data }) => [p, addPic(id, data)])); set(id, { body: swapPics(body, to) }); return id; } },
});
