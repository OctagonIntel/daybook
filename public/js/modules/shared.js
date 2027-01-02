// Shared: notes and lists for people you trust. Only what you pick is shared, and only with who you pick.
import { register, all, h, ui, settle, fmt, monthStart, toast, requestRender, enabled, can, act } from '../core.js';
import { plainBao as bao, ownDrawings, asPicture } from './bao.js';
import * as s from '../sharing.js';
import { picture, addPicture, sendMissing, allPictures } from '../shared-pics.js';
import { shrink, drawSheet } from '../pictures.js';
import { readPlan } from '../plan-share.js';
import { pad, closePad } from '../note-pad.js';
import { icon } from '../event-sheet.js';
import { plainNote, joinNotes } from '../note-doc.js';

const FACES = { happy: 'Happy', love: 'Loving', party: 'Cheering', nap: 'Sleepy' };
const go = patch => { Object.assign(ui, patch); requestRender(); scrollTo(0, 0); }, left = t => t.entries.filter(e => !e.got).length;
const clock = iso => new Intl.DateTimeFormat(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const names = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const who = t => (t.mine ? (t.with.length ? `Shared with ${names(t.with)}` : 'Only you, for now') : `From ${t.owner}${t.with.filter(n => n !== t.owner).length ? `, also with ${names(t.with.filter(n => n !== t.owner))}` : ''}`);
// One press at a time, so a slow connection can't send anything twice.
const busy = async fn => { if (ui.sharing) return; ui.sharing = true; requestRender(); try { await fn(); } finally { ui.sharing = false; requestRender(); } };

function nameForm(first) {
  const now = s.mine() || {}, name = h('input', { k: 'sharename', maxlength: 40, required: true, autocomplete: 'given-name', value: now.name || '' }), face = ui.shareface || now.face || 'happy';
  return h('form', { class: 'shareme', onsubmit: e => { e.preventDefault(); const v = name.value.trim(); if (!v) return; busy(async () => { if (await s.ask('me', { name: v, face }) === undefined) return; settle(name); ui.shareface = ''; ui.sharename = false; }); } },
    h('label', {}, 'Your name, as they’ll see it', name),
    h('div', { class: 'faces', role: 'group', 'aria-label': 'Your picture' }, Object.entries(FACES).map(([f, l]) => h('button', { type: 'button', 'aria-label': l, 'aria-pressed': String(f === face), onclick: () => { ui.shareface = f; requestRender(); } }, bao(f)))),
    h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !!ui.sharing }, first ? 'Continue' : 'Save'), !first && h('button', { type: 'button', onclick: () => { ui.sharename = false; ui.shareface = ''; requestRender(); } }, 'Cancel')));
}
const SAID = { asked: 'Done. They need to say yes before anything can be shared.', wrong: 'That code doesn’t work. It may be used up, older than a day, or mistyped.', own: 'That’s your own code. Send it to the other person.', already: 'You’re already connected with them.', slow: 'Too many tries. Wait an hour, then try again.', full: 'One of you already has 20 people, which is the most.', name: 'Add your name first.' };
function invites() {
  const code = h('input', { k: 'sharecode', 'aria-label': 'Their code', placeholder: 'ABCDE-FGHJK', maxlength: 20, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' }), made = ui.sharecode && s.inviteUntil() && ui.sharecode;
  return h('div', { class: 'invites' },
    made ? h('div', { class: 'codebox' }, h('p', {}, 'Send this to one person. They open Shared in their own Little Dumpling and type it in.'), h('p', { class: 'code' }, `${made.slice(0, 5)}-${made.slice(5)}`),
      h('p', { class: 'meta' }, `Works once, until ${clock(s.inviteUntil())}. You’ll be asked before they’re connected.`),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: async () => { try { await navigator.clipboard.writeText(`${made.slice(0, 5)}-${made.slice(5)}`); toast('Code copied'); } catch { toast('Copying isn’t allowed here. Press and hold the code instead.'); } } }, 'Copy code'), h('button', { disabled: !!ui.sharing, onclick: () => busy(async () => { await s.ask('invite', { make: false }); ui.sharecode = ''; }) }, 'Cancel it')))
      : h('div', {}, h('button', { disabled: !!ui.sharing, onclick: () => busy(async () => { const r = await s.ask('invite', { make: true }); if (r) ui.sharecode = r.code; }) }, 'Invite someone'), s.inviteUntil() && h('p', { class: 'meta' }, 'You have a code waiting to be used. Making a new one cancels it.')),
    h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const v = code.value.trim(); if (!v) return; busy(async () => { const r = await s.ask('join', { code: v }); if (r === undefined) return; ui.sharesaid = SAID[r] || ''; if (r === 'asked') { code.value = ''; settle(code); } }); } }, code, h('button', { disabled: !!ui.sharing }, 'Use their code')),
    ui.sharesaid && h('p', { class: 'meta', role: 'status' }, ui.sharesaid));
}
function peopleList() {
  const list = s.people().filter(p => p.state !== 'asks');
  return h('section', { class: 'block' }, h('h3', {}, 'People'),
    list.length > 0 && h('ul', { class: 'list' }, list.map(p => h('li', {}, h('span', { class: 'face' }, bao(p.face)), h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, p.name), h('span', { class: 'meta' }, p.state === 'on' ? 'Connected' : 'Waiting for their yes'))),
      ui.shareend === p.id ? [h('button', { class: 'danger', disabled: !!ui.sharing, onclick: () => busy(async () => { if (await s.ask('answer', { person: p.id, yes: false }) !== undefined) { toast(p.state === 'on' ? `You’re no longer connected with ${p.name}` : 'Request cancelled'); ui.shareend = ''; } }) }, p.state === 'on' ? 'Disconnect' : 'Cancel request'), h('button', { onclick: () => { ui.shareend = ''; requestRender(); } }, 'Keep')]
        : h('button', { class: 'quiet', 'aria-label': `Remove ${p.name}`, onclick: () => { ui.shareend = p.id; requestRender(); } }, '×')))),
    ui.shareend && s.people().some(p => p.id === ui.shareend && p.state === 'on') && h('p', { class: 'meta' }, 'You’ll both stop seeing what the other shared, straight away.'), invites(),
    ui.sharename ? nameForm() : h('button', { class: 'quiet', onclick: () => { ui.sharename = true; requestRender(); } }, `They see you as ${s.mine().name}. Change`));
}
const asks = () => s.people().filter(p => p.state === 'asks').map(p => h('section', { class: 'asks' }, h('span', { class: 'face' }, bao(p.face)), h('div', {}, h('p', {}, h('strong', {}, p.name), ' used your code. Is this who you sent it to?'), h('p', { class: 'meta' }, 'They’ll only see things you pick.'),
  h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !!ui.sharing, onclick: () => busy(async () => { if (await s.ask('answer', { person: p.id, yes: true }) !== undefined) toast(`You’re connected with ${p.name}`); }) }, 'Yes, connect'), h('button', { disabled: !!ui.sharing, onclick: () => busy(() => s.ask('answer', { person: p.id, yes: false })) }, 'No')))));

const make = kind => busy(async () => {
  const id = crypto.randomUUID(), r = await s.ask('save', { thing: id, kind, title: kind === 'list' ? 'Shopping list' : 'New note', body: '', base: 0 });
  if (r) go({ sharedopen: id });
});
const planned = t => { const p = readPlan(t.body); return p ? `Plan, ${fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Plan'; };
const showPlan = t => { const p = readPlan(t.body); s.saw(t); if (p) go({ view: 'calendar', mode: 'month', date: p.date, month: monthStart(p.date) }); if (p) act('plans.open', { id: 'sh:' + t.id }); };
function overview() {
  const list = s.things();
  return [asks(), h('section', { class: 'block first' },
    list.length ? h('ul', { class: 'list' }, list.map(t => h('li', {}, h('button', { class: 'itemtext', k: 'th' + t.id, onclick: () => (t.kind === 'plan' ? showPlan(t) : go({ sharedopen: t.id })) }, h('span', { class: 'title' }, t.title, s.isNew(t) && h('span', { class: 'newtag' }, 'New')), h('span', { class: 'meta' }, [s.changed(t) && `${t.edited} changed this`, t.kind === 'list' ? (t.entries.length ? (left(t) ? `${left(t)} to get` : 'All done') : 'Empty list') : t.kind === 'plan' ? planned(t) : 'Note', who(t)].filter(Boolean).join(' · ')))))) : h('p', { class: 'empty' }, 'The table’s set for two, but it’s empty. Start a list or a note, then pick who sees it.'),
    h('div', { class: 'row' }, h('button', { disabled: !!ui.sharing, onclick: () => make('list') }, 'New list'), h('button', { disabled: !!ui.sharing, onclick: () => make('note') }, 'New note')), h('p', { class: 'meta' }, 'To share a plan, tap it on your calendar and pick who it’s with.')), peopleList()];
}

function listBody(t) {
  const text = h('input', { k: 'sharednew' + t.id, 'aria-label': 'Item to add', placeholder: 'e.g. 6 eggs', maxlength: 200 }), add = (...l) => s.change(...l.map(text => ({ thing: t.id, id: crypto.randomUUID(), text })));
  const have = new Set(t.entries.map(e => e.text.toLowerCase().trim())), own = enabled().some(m => m.id === 'shopping') ? [...new Map(all('shop').filter(i => !i.cleared && !i.got && !have.has(i.text.toLowerCase().trim())).map(i => [i.text.toLowerCase().trim(), i.text.trim().slice(0, 200)])).values()].filter(Boolean) : [], got = t.entries.filter(e => e.got);
  return h('section', { class: 'block' }, h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const v = text.value.trim(); if (!v) return; text.value = ''; settle(text); add(v); } }, text, h('button', { class: 'primary' }, 'Add')),
    h('ul', { class: 'list' }, [...t.entries].sort((a, b) => a.got - b.got).map(e => { const box = h('input', { type: 'checkbox', k: 'se' + e.id, onchange: x => s.change({ thing: t.id, id: e.id, got: x.target.checked }) }); box.checked = e.got;
      return h('li', { class: e.got ? 'done' : '' }, h('label', { class: 'itemtext' }, box, h('span', { class: 'title' }, e.text)), h('button', { class: 'quiet', 'aria-label': `Remove ${e.text}`, onclick: () => s.change({ thing: t.id, id: e.id, gone: true }) }, '×')); })),
    h('div', { class: 'row' }, got.length > 0 && h('button', { onclick: () => s.change(...got.map(e => ({ thing: t.id, id: e.id, gone: true }))) }, `Clear ${got.length} ticked`), own.length > 0 && h('button', { onclick: () => { add(...own); toast(`${own.length} ${own.length === 1 ? 'item' : 'items'} copied from your own list`); } }, `Copy ${own.length} from my list`)),
    s.unsent() > 0 && s.state.error && h('p', { class: 'meta', role: 'status' }, 'Saved here. It’s sent when you’re back online.'));
}
// Pictures, for the notepad. What you add waits on this device until you save.
const picsFor = t => ({
  get: id => picture(t, id), mine: ownDrawings, copy: d => addPicture(t.id, asPicture(d)),
  photo: async file => { try { return addPicture(t.id, await shrink(file)); } catch { toast('That picture couldn’t be opened here'); return null; } },
  draw: async id => { const data = await drawSheet(id && picture(t, id)?.data); return data ? addPicture(t.id, { strokes: true, data }) : null; },
});
// The title of a list, and the title and text of a note. What you type is kept on this device until it's saved.
function words(t) {
  const d = s.draft(t.id), now = d || t, title = h('input', { class: 'sharedtitle', 'aria-label': 'Title', maxlength: 120, value: now.title, k: 'st' + t.id }), note = t.kind === 'note';
  let body = now.body || '';
  const save = base => busy(async () => { const v = { title: title.value.trim() || t.title, body: note ? body : '' }; if (note) try { await sendMissing(t, body); } catch (e) { return toast(s.explain(e)); } const r = await s.ask('save', { thing: t.id, kind: t.kind, ...v, base }); if (r) { settle(title); s.setDraft(t.id, null); toast('Saved'); } });
  const typed = () => { const first = !s.draft(t.id); s.setDraft(t.id, { title: title.value, body: note ? body : '', base: s.draft(t.id)?.base || t.rev }); if (first) { saving.hidden = false; requestRender(); } };
  title.addEventListener('input', typed);
  const drop = () => { settle(title); s.setDraft(t.id, null); requestRender(); }, clash = d && d.base !== t.rev;
  const saving = h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !!ui.sharing }, 'Save'), h('button', { type: 'button', onclick: drop }, 'Undo changes')); saving.hidden = !d || clash;
  return h('form', { class: 'words', onsubmit: e => { e.preventDefault(); const x = s.draft(t.id); if (x && x.base === t.rev) save(x.base); } }, title, note && pad('shared' + t.id, body, { label: 'Note', hint: 'Write something…', max: 60000, stay: () => ui.view === 'shared' && ui.sharedopen === t.id, change: v => { body = v; typed(); }, pics: picsFor(t) }),
    clash && h('div', { class: 'clash', role: 'alert' }, h('p', {}, h('strong', {}, `${t.edited || 'Someone'} changed this while you were writing.`), ' Their version:'), h('p', { class: 'theirs' }, [t.title !== d.title && t.title, plainNote(t.body)].filter(Boolean).join('\n') || 'Empty'),
      h('div', { class: 'row' }, note && t.body && h('button', { type: 'button', class: 'primary', onclick: () => { const both = joinNotes(t.body, body); if (both.length > 60000) return toast('Together they’re too long for one note'); s.setDraft(t.id, { title: title.value, body: both, base: t.rev }); settle(title); requestRender(); } }, 'Put both together'), h('button', { type: 'button', onclick: () => save(t.rev) }, 'Use mine'), h('button', { type: 'button', onclick: drop }, 'Use theirs'))),
    saving);
}
function one(t) {
  const on = s.people().filter(p => p.state === 'on'), pick = (p, yes) => busy(() => s.ask('with', { thing: t.id, people: yes ? [...t.people, p.id] : t.people.filter(x => x !== p.id) }));
  const end = h('div', { class: 'card sureend', role: 'alertdialog', 'aria-label': t.mine ? 'Delete it?' : 'Leave it?' }, h('p', {}, t.mine ? (t.with.length ? `Delete “${t.title}” for everyone? This can’t be undone.` : `Delete “${t.title}”? This can’t be undone.`) : `Stop seeing “${t.title}”? ${t.owner} keeps it, and can add you again.`),
    h('div', { class: 'row' }, h('button', { class: 'danger', k: 'sharedsure', disabled: !!ui.sharing, onclick: () => busy(async () => { if (await s.ask('leave', { thing: t.id }) !== undefined) { s.setDraft(t.id, null); closePad(); go({ sharedopen: '', shareend: '' }); toast(t.mine ? 'Deleted' : 'It’s off your list'); } }) }, t.mine ? 'Delete it' : 'Leave it'), h('button', { onclick: () => { ui.shareend = ''; requestRender(); } }, 'Keep it')));
  return [h('div', { class: 'notebar' }, h('button', { class: 'quiet back', onclick: () => { closePad(); go({ sharedopen: '', shareend: '' }); } }, '‹ Shared'), h('span', { class: 'meta' }), h('button', { class: 'quiet binner', k: 'sharedbin', 'aria-label': t.mine ? 'Delete this' : 'Leave this', title: t.mine ? 'Delete' : 'Leave', onclick: () => { document.activeElement?.blur(); ui.shareend = t.id; requestRender(); scrollTo(0, 0); } }, icon('bin')), h('button', { class: 'quiet doner', onmousedown: e => e.preventDefault(), onclick: () => document.activeElement?.blur() }, 'Done')), ui.shareend === t.id && end, words(t), h('p', { class: 'meta' }, [who(t), t.edited && `last changed by ${t.edited}`, fmt(t.at.slice(0, 10), { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')), t.kind === 'list' && listBody(t),
    t.mine && h('section', { class: 'block' }, h('h3', {}, 'Who can see and change it'), on.length ? on.map(p => { const b = h('input', { type: 'checkbox', k: 'sw' + p.id, disabled: !!ui.sharing, onchange: e => pick(p, e.target.checked) }); b.checked = t.people.includes(p.id); return h('label', { class: 'setting' }, h('div', { class: 'named' }, h('span', { class: 'face' }, bao(p.face)), h('span', {}, p.name)), b); }) : h('p', { class: 'meta' }, 'Only you. Connect with someone on the Shared page first.')),
    h('div', { class: 'row block' }, t.kind === 'note' && can('notes.keep') && h('button', { class: 'quiet', disabled: !!ui.sharing, onclick: () => busy(async () => { const pics = await allPictures(t), id = act('notes.keep', { title: t.title, body: t.body, pics }); closePad(); ui.sharedopen = ''; act('notes.open', id); toast(pics.length < (t.pics || []).length ? 'Copied to your own notes, but some pictures couldn’t be fetched' : 'Copied to your own notes'); }) }, 'Copy to my notes'))];
}
function view() {
  if (Date.now() - s.state.asked > 8000 && !s.state.busy) setTimeout(s.refresh, 0);
  const asked = ui.sharedopen && s.thing(ui.sharedopen), open = asked && asked.kind !== 'plan' && asked, page = (...kids) => h('div', { class: 'page sharedpage' }, !open && h('div', { class: 'bar' }, h('h2', {}, 'Shared')), s.state.error && !open && h('p', { class: 'meta', role: 'status' }, s.state.error), kids);
  s.looking(); s.saw(open);
  if (!s.loaded()) return page(!s.state.error && h('p', { class: 'meta' }, 'One moment, pouring…'));
  if (!s.mine()) return page(h('p', { class: 'lead' }, 'Keep a shopping list or a note together with someone you trust. They need their own Little Dumpling login.'), h('p', { class: 'meta' }, 'Only what you pick is shared. Your ratings, plans, goals and everything else stay yours alone.'), nameForm(true));
  return page(open ? one(open) : overview());
}
s.watchShared(() => ui.view === 'shared' && enabled().some(m => m.id === 'shared'));
register({ id: 'shared', name: 'Shared', about: 'One table for two: lists, notes and plans with people you trust.', view, fresh: () => s.news() > 0, actions: { 'shared.things': () => s.things() } });
