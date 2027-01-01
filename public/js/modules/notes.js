// Notes: your own notepad. Each note has its own paper and lettering, saves itself, and can be handed over to Shared.
import { register, all, get, set, newId, remove, h, ui, fmt, settle, toast, requestRender, enabled } from '../core.js';
import { pad, preview, lookClass, closePad } from '../note-pad.js';
import { nameNote, plainNote, ticks, writeNote, line } from '../note-doc.js';
import * as s from '../sharing.js';
import { bao } from './bao.js';

const go = id => { flush(); ui.noteopen = id; ui.notemore = false; if (!id) closePad(); requestRender(); scrollTo(0, 0); };
// Saved a moment after you stop typing, and straight away when you leave.
let wait = null, timer;
function later(id, patch) { wait = { id, patch: { ...(wait?.id === id ? wait.patch : {}), ...patch } }; clearTimeout(timer); timer = setTimeout(flush, 900); }
export function flush() { clearTimeout(timer); if (!wait) return; const { id, patch } = wait; wait = null; if (get(id)) set(id, { ...patch, at: new Date().toISOString() }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);
document.addEventListener('signed-out', () => { wait = null; closePad(); });

const START = { note: '', list: writeNote({ look: {}, lines: [line('k')] }) };
function start(kind) { const id = newId('note'); set(id, { type: 'note', title: '', body: START[kind], at: new Date().toISOString() }); go(id); setTimeout(() => document.querySelector('.pad .paper')?.focus(), 60); }
const sharing = () => enabled().some(m => m.id === 'shared');
async function share(n) {
  flush(); n = get(n.id);
  if (!s.mine() || !s.people().some(p => p.state === 'on')) { toast('Connect with someone on the Shared page first'); ui.view = 'shared'; ui.sharedopen = ''; return requestRender(); }
  ui.sharing = true; requestRender();
  const id = crypto.randomUUID(), r = await s.ask('save', { thing: id, kind: 'note', title: nameNote(n).slice(0, 120), body: n.body || '', base: 0 });
  ui.sharing = false;
  if (!r) return requestRender();
  ui.noteopen = ''; closePad(); remove([n.id], 'Moved to Shared. Now pick who sees it.'); ui.view = 'shared'; ui.sharedopen = id; requestRender(); scrollTo(0, 0);
}
function card(n) {
  const p = preview(n.body), t = ticks(n.body);
  return h('li', {}, h('button', { class: `notecard ${lookClass(p.look)}`, k: 'nc' + n.id, onclick: () => go(n.id) }, h('span', { class: 'title' }, n.pin && h('span', { class: 'pin', 'aria-label': 'Pinned' }, '●'), nameNote(n)), h('span', { class: 'peek', 'aria-hidden': 'true' }, n.title ? p.body : p.body.slice(1)),
    h('span', { class: 'when' }, [t.all && `${t.done} of ${t.all} ticked`, n.at && fmt(n.at.slice(0, 10), { day: 'numeric', month: 'short' })].filter(Boolean).join(' · '))));
}
function one(n) {
  const saved = wait?.id === n.id ? { ...n, ...wait.patch } : n;
  const title = h('input', { class: 'notetitle', k: 'nt' + n.id, 'aria-label': 'Title', placeholder: 'Title', maxlength: 120, value: saved.title || '', oninput: e => { later(n.id, { title: e.target.value }); settle(e.target); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector('.pad .paper')?.focus(); } } });
  return h('div', { class: 'page notepage' }, h('div', { class: 'notebar' }, h('button', { class: 'quiet back', onclick: () => { if (!title.value.trim() && !plainNote((wait?.id === n.id && wait.patch.body) || get(n.id)?.body).replace(/[☐☑•\s]/g, '')) { wait = null; set(n.id, { deleted: true }); } go(''); } }, '‹ Notes'), h('span', { class: 'meta', role: 'status' }, 'Saves itself')),
    title, pad(n.id, saved.body || '', { label: 'Note', hint: 'Jot something down…', max: 60000, stay: () => ui.view === 'notes' && ui.noteopen === n.id, change: body => later(n.id, { body }), leave: flush }),
    h('div', { class: 'row notefoot' }, h('button', { class: 'quiet', 'aria-pressed': String(!!n.pin), onclick: () => set(n.id, { pin: !n.pin }) }, n.pin ? 'Unpin' : 'Pin to the top'), sharing() && h('button', { class: 'quiet', disabled: !!ui.sharing, onclick: () => share(n) }, 'Share'),
      h('button', { class: 'quiet', onclick: async () => { flush(); const x = get(n.id); try { await navigator.clipboard.writeText([x.title, plainNote(x.body)].filter(Boolean).join('\n\n')); toast('Copied'); } catch { toast('Copying isn’t allowed here'); } } }, 'Copy text'), h('button', { class: 'quiet', onclick: () => { flush(); remove([n.id], 'Note put in the bin'); go(''); } }, 'Delete')));
}
function view() {
  const open = ui.noteopen && get(ui.noteopen); if (open) return one(open);
  const list = [...all('note')].sort((a, b) => !!b.pin - !!a.pin || (b.at || '').localeCompare(a.at || '')), theirs = sharing() ? s.things().filter(t => t.kind === 'note') : [];
  return h('div', { class: 'page notespage' }, h('div', { class: 'bar' }, h('h2', {}, 'Notes'), h('div', { class: 'row' }, h('button', { onclick: () => start('list') }, 'New checklist'), h('button', { class: 'primary', onclick: () => start('note') }, 'New note'))),
    list.length ? h('ul', { class: 'notegrid' }, list.map(card)) : h('div', { class: 'emptyscene' }, bao('nap'), h('p', {}, 'A clean page and a pot of tea.'), h('p', { class: 'meta' }, 'Lists, half-ideas, that thing you’ll forget by lunch. Every note can have its own paper and lettering.')),
    theirs.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Shared with others'), h('ul', { class: 'notegrid' }, theirs.map(t => { const p = preview(t.body); return h('li', {}, h('button', { class: `notecard ${lookClass(p.look)}`, onclick: () => { ui.view = 'shared'; ui.sharedopen = t.id; requestRender(); scrollTo(0, 0); } }, h('span', { class: 'title' }, t.title), h('span', { class: 'peek', 'aria-hidden': 'true' }, p.body), h('span', { class: 'when' }, t.mine ? t.with.join(', ') || 'Only you, for now' : `From ${t.owner}`))); }))));
}
register({ id: 'notes', name: 'Notes', about: 'A notepad with tick boxes, highlighters and your choice of paper.', view, actions: { 'notes.list': () => all('note'), 'notes.open': id => { ui.view = 'notes'; go(id); } } });
