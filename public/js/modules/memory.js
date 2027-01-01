// What Bao remembers about you, and the page where you can read it and erase it.
import { register, all, get, getAny, put, set, newId, settle, h, ui, today, fmt, can, act, toast, requestRender } from '../core.js';
import { baoName } from './bao.js';
import { learn } from './memory-read.js';
import { read } from '../talk.js';

export const facts = () => all('fact').filter(f => f.said).sort((a, b) => (a.at || '').localeCompare(b.at || '') || a.id.localeCompare(b.id));
export const known = (kind, who) => facts().filter(f => f.kind === kind && (who === undefined || f.who === who));
const low = s => (s || '').toLowerCase().trim();
// One answer where only one makes sense (your name, your birthday, who your sister is); otherwise it joins the list.
export function hold(list) {
  const undo = [], ops = [];
  for (const f of list) {
    const all_ = facts(), same = all_.find(x => x.kind === f.kind && (['name', 'birthday'].includes(f.kind) || (f.kind === 'word' ? low(x.who) === low(f.who) : f.kind === 'person' && !/friend|colleague|cousin|aunt|uncle|sister|brother|son|daughter|niece|nephew|cat|dog|pet|bird|rabbit/.test(f.who) ? x.who === f.who : low(x.value) === low(f.value) && (f.kind !== 'person' || x.who === f.who))));
    const against = { like: 'dislike', dislike: 'like' }[f.kind], turned = against && all_.find(x => x.kind === against && low(x.value) === low(f.value));
    if (turned) { ops.push(...blank([turned.id])); undo.push(back(turned)); }
    const id = same?.id || newId('fact'), clip = s => String(s || '').slice(0, 500);
    ops.push({ id, patch: { type: 'fact', kind: f.kind, value: clip(f.value), who: clip(f.who), said: clip(f.said), at: same?.at || new Date().toISOString(), deleted: false } });
    undo.push(same ? back(same) : blank([id])[0]);
  }
  if (ops.length) put(...ops);
  return () => put(...undo);
}
// Erasing empties the record as well as hiding it, so the words themselves are gone from the database too.
const back = f => ({ id: f.id, patch: { type: 'fact', kind: f.kind, value: f.value || '', who: f.who || '', said: f.said || '', at: f.at || '', deleted: false } });
const blank = ids => ids.map(id => ({ id, patch: { deleted: true, value: '', who: '', said: '', at: '' } }));
export function erase(ids) { const old = ids.map(id => back(get(id))); put(...blank(ids)); return () => put(...old); }

// What you enjoy talking about, as a small score for each subject.
export const taste = key => (getAny('taste') && !getAny('taste').deleted ? getAny('taste')[key] || 0 : 0);
export const enjoy = (key, by) => { if (can('memory.list')) set('taste', { type: 'taste', deleted: false, [key]: Math.max(-4, Math.min(6, taste(key) + by)) }); };
const birthday = f => `${f.said}: ${fmt('2028-' + f.value, { day: 'numeric', month: 'long' })}`;
export const say = f => (f.kind === 'birthday' ? birthday(f) : f.said);

const GROUPS = [['You', ['name', 'birthday', 'fact']], ['People and pets', ['person']], ['You like', ['like']], ['You don’t like', ['dislike']], ['You don’t eat', ['avoid']], ['Your words', ['word']]];
const SUBJECTS = { 'joke:food': 'Food jokes', 'joke:work': 'Work jokes', 'joke:animals': 'Animal jokes', 'joke:silly': 'Silly jokes', 'topic:food': 'Chatting about food', 'topic:dreams': 'Daydreams', 'topic:joys': 'Small joys', 'topic:rather': 'Would you rather', 'topic:bao': 'Questions about him', 'topic:move': 'Chatting about the move' };
function view() {
  const list = facts(), box = h('input', { k: 'teach', maxlength: 300, autocomplete: 'off', 'aria-label': 'Tell him something', placeholder: 'I love mangoes. My cat is called Miso' }), tastes = Object.keys(SUBJECTS).filter(k => taste(k) > 0);
  return h('div', { class: 'knows' }, h('p', {}, list.length ? `Everything ${baoName()} remembers is on this page.` : `${baoName()} doesn’t know much about you yet. Tell him something here, or in the chat.`), h('p', { class: 'meta' }, 'It’s stored with the rest of your app, in your own account. He only keeps clear statements, and he tells you when he does.'),
    h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); const t = box.value.trim(); if (!t) return; box.value = ''; settle(box); if (read(t, { now: today() }).do === 'crisis') { ui.baotab = 'talk'; act('chat.say', t); return requestRender(); } const bits = t.split(/(?<=[.!])\s+/).flatMap(s => { const got = learn(s, today()); return got.length ? got : [{ kind: 'fact', value: s, said: s.replace(/^./, c => c.toUpperCase()) }]; }); const undo = hold(bits); toast('Remembered', undo); } }, box, h('button', { class: 'primary' }, 'Tell him')),
    GROUPS.map(([name, kinds]) => [name, list.filter(f => kinds.includes(f.kind))]).filter(([, l]) => l.length).map(([name, l]) => h('section', { class: 'block' }, h('h3', {}, name), h('ul', { class: 'list' }, l.map(f => h('li', {}, h('span', { class: 'itemtext' }, say(f)), h('button', { class: 'quiet', k: 'forget' + f.id, 'aria-label': `Forget: ${say(f)}`, onclick: () => toast('Forgotten', erase([f.id])) }, '×')))))),
    tastes.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'What you enjoy'), h('p', { class: 'meta' }, 'He brings these up more often.'), h('div', { class: 'chips' }, tastes.map(k => h('button', { 'aria-label': `Forget that I enjoy ${SUBJECTS[k].toLowerCase()}`, onclick: () => set('taste', { [k]: 0 }) }, `${SUBJECTS[k]} ×`)))),
    (list.length > 0 || tastes.length > 0) && h('div', { class: 'row block' }, ui.forgetting ? [h('p', {}, 'Erase all of it? This can’t be undone.'), h('button', { class: 'danger', onclick: () => { ui.forgetting = false; forgetAll(); toast('All forgotten. Nice to meet you!'); } }, 'Erase everything'), h('button', { onclick: () => { ui.forgetting = false; requestRender(); } }, 'Keep it')] : h('button', { class: 'quiet', onclick: () => { ui.forgetting = true; requestRender(); } }, 'Erase everything he knows')));
}
function forgetAll() { const t = getAny('taste'); put(...blank(all('fact').map(f => f.id)), ...(t ? [{ id: 'taste', patch: { deleted: true, ...Object.fromEntries(Object.keys(SUBJECTS).map(k => [k, 0])) } }] : [])); ui.chat = null; }

register({
  id: 'memory', name: 'Bao’s memory', label: () => `${baoName()}’s memory`, about: 'He remembers what you tell him about yourself, and brings it up. You can read and erase it all.',
  actions: { 'memory.list': facts, 'memory.view': view, 'memory.avoid': () => [...new Set([...known('avoid'), ...known('dislike')].map(f => f.value))] },
});
