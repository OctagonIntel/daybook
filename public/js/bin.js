// Settings > Account: restoring a saved copy, and the list of deleted things.
import { h, ui, getAny, put, everything, fmt, toast, settle, requestRender } from './core.js';
import { readCopy, compare, bin, wipe, isLocked, openCopy } from './safekeeping.js';
import { thing } from './sharing.js';

const some = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const send = ops => { for (let i = 0; i < ops.length; i += 2000) put(...ops.slice(i, i + 2000)); };
function unpack(text) { const copy = readCopy(text, thing); ui.restoring = { ...copy, ...compare(copy.records, getAny) }; }
async function choose(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 50e6) throw new Error('That file is too big to be a Little Dumpling copy.');
    const text = await file.text();
    if (isLocked(text)) ui.lockedcopy = text; else unpack(text);
  } catch (x) { ui.restoring = null; toast(x.message); }
  requestRender();
}
function restore() {
  const { add, change } = ui.restoring, old = change.map(o => ({ id: o.id, patch: Object.fromEntries(Object.keys(o.patch).map(k => [k, getAny(o.id)[k] ?? ''])) }));
  ui.restoring = null;
  send([...add, ...change]);
  toast('Your copy is restored', () => send([...add.map(o => ({ id: o.id, patch: { deleted: true } })), ...old]));
}
export function restoreRow() {
  const r = ui.restoring, input = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: choose }), cancel = h('button', { onclick: () => { ui.restoring = null; requestRender(); } }, 'Cancel');
  if (ui.lockedcopy) {
    const pass = h('input', { k: 'openpass', type: 'password', autocomplete: 'off', 'aria-label': 'Password of this copy', placeholder: 'Password of this copy' });
    return h('form', { class: 'row restoring', onsubmit: async e => { e.preventDefault(); const p = pass.value; if (!p || ui.unlocking) return; ui.unlocking = true; try { const text = await openCopy(ui.lockedcopy, p); ui.lockedcopy = ''; pass.value = ''; settle(pass); unpack(text); } catch (x) { toast(x.message); } ui.unlocking = false; requestRender(); } }, pass, h('button', { class: 'primary' }, 'Open it'), h('button', { type: 'button', onclick: () => { ui.lockedcopy = ''; requestRender(); } }, 'Cancel'));
  }
  if (!r) return [input, h('button', { onclick: () => input.click() }, 'Restore a copy')];
  return h('div', { class: 'restoring' }, h('p', {}, r.add.length + r.change.length ? `This copy${r.at ? ` from ${fmt(r.at, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''} brings back ${some(r.add.length, 'missing thing')} and changes ${some(r.change.length, 'other')} to how ${r.change.length === 1 ? 'it was' : 'they were'} then. Anything newer stays.` : 'Everything in this copy is already here.', r.skipped > 0 && ` ${some(r.skipped, 'entry').replace('entrys', 'entries')} couldn’t be read.`),
    h('div', { class: 'row' }, r.add.length + r.change.length > 0 && h('button', { class: 'primary', onclick: restore }, 'Restore it'), cancel));
}
export function binPage() {
  const list = bin(everything()), shown = ui.open.allbin ? list : list.slice(0, 20), ids = list.flatMap(g => g.ids);
  if (!list.length) return h('p', { class: 'meta' }, 'All swept up. Deleted notes, plans, goals, recipes and drawings wait here until you empty it.');
  return [h('ul', { class: 'list' }, shown.map(g => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, g.name), h('span', { class: 'meta' }, [g.kind, g.ids.length > 1 && `and ${g.ids.length - 1} more with it`, g.at && `deleted ${fmt(g.at.slice(0, 10), { day: 'numeric', month: 'short' })}`].filter(Boolean).join(' · ')))), h('button', { k: 'back' + g.ids[0], 'aria-label': `Bring back ${g.name}`, onclick: () => { put(...g.ids.map(id => ({ id, patch: { deleted: false } }))); toast(`${g.name} is back`); } }, 'Bring back')))),
    list.length > shown.length && h('button', { class: 'quiet', onclick: () => { ui.open.allbin = true; requestRender(); } }, `Show all ${list.length}`),
    h('div', { class: 'row' }, ui.emptying ? [h('p', {}, `Erase ${some(ids.length, 'deleted thing')} for good? This can’t be undone.`), h('button', { class: 'danger', onclick: () => { ui.emptying = false; send(wipe(ids, getAny)); toast('Erased for good'); } }, 'Erase for good'), h('button', { onclick: () => { ui.emptying = false; requestRender(); } }, 'Keep them')] : h('button', { class: 'quiet', onclick: () => { ui.emptying = true; requestRender(); } }, 'Empty'))];
}
