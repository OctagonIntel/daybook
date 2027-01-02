// Topics: what an event, a goal or a whole day is about, each with its own colour.
import { h, ui, get, set, settings, newId, toast, requestRender, settle } from './core.js';
import { TINTS, MOST_TOPICS, tidyTopics, goalTopic, eventTopic } from './tints.js';

export const topics = () => tidyTopics(settings().topics);
export const topicOfGoal = g => goalTopic(topics(), g);
export const topicOf = p => eventTopic(topics(), p, p.goal && get(p.goal));
// An event's own colour wins; otherwise it has its topic's.
export const painted = p => { const tint = p.tint || topicOf(p)?.tint || ''; return tint === (p.tint || '') ? p : { ...p, tint }; };
export const byTopic = () => settings().daycolour === 'topic';
export const topicOfDay = date => { const id = get('day:' + date)?.topic; return (id && topics().find(t => t.id === id)) || null; };

// A list to pick a topic from. usual: what it would be if you pick nothing.
export const topicPicker = (k, value, usual, done, label = 'Topic') => h('select', { k, 'aria-label': label, value: value === 'none' || topics().some(t => t.id === value) ? value : '', onchange: e => done(e.target.value) },
  h('option', { value: '' }, usual || 'No topic'), usual && h('option', { value: 'none' }, 'No topic'), topics().map(t => h('option', { value: t.id }, t.name)));
export const dayPicker = date => h('label', { class: 'daytopic' }, h('span', { class: 'meta' }, 'This day is about'), topicPicker('daytopic' + date, get('day:' + date)?.topic || '', 'Whatever’s on it', topic => set('day:' + date, { type: 'day', date, topic }), 'This day is about'));

const save = list => set('settings', { type: 'settings', topics: list });
// The list in Settings. Tap a colour to change it; the choices only show for that one.
export function topicsCard() {
  const list = topics(), change = (id, patch) => save(list.map(t => (t.id === id ? { ...t, ...patch } : t))), fresh = h('input', { k: 'newtopic', maxlength: 30, required: true, 'aria-label': 'New topic', placeholder: 'A new topic', autocomplete: 'off' });
  return [h('p', { class: 'meta' }, 'Give an event or a goal a topic and it takes that colour. Steps follow their goal.'),
    h('ul', { class: 'topiclist' }, list.map(t => h('li', {},
      h('button', { class: `swatchbtn tint-${t.tint || 'none'}`, k: 'topictint' + t.id, 'aria-expanded': String(ui.topicopen === t.id), 'aria-label': `Colour of ${t.name}: ${TINTS.find(x => x[0] === t.tint)[1]}`, onclick: () => { ui.topicopen = ui.topicopen === t.id ? '' : t.id; requestRender(); } }),
      h('input', { k: 'topicname' + t.id, maxlength: 30, 'aria-label': `Name of ${t.name}`, value: t.name, onchange: e => { const name = e.target.value.trim(); settle(e.target); if (name) change(t.id, { name }); else requestRender(); } }),
      h('button', { class: 'quiet', 'aria-label': `Remove ${t.name}`, title: 'Remove', onclick: () => { save(list.filter(x => x.id !== t.id)); toast(`${t.name} removed. What had it keeps everything but the colour.`, () => save(list)); } }, '×'),
      ui.topicopen === t.id && h('div', { class: 'evtints', role: 'group', 'aria-label': `Colour of ${t.name}` }, TINTS.slice(1).map(([v, l]) => h('button', { k: `topic${t.id}${v}`, class: `tint-${v}`, 'aria-label': l, title: l, 'aria-pressed': String(t.tint === v), onclick: () => { ui.topicopen = ''; change(t.id, { tint: v }); } })))))),
    list.length < MOST_TOPICS && h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const name = fresh.value.trim(); if (!name) return; fresh.value = ''; settle(fresh); const used = new Set(list.map(t => t.tint)), id = newId('topic'); ui.topicopen = id; save([...list, { id, name, tint: TINTS.slice(1).find(([v]) => !used.has(v))?.[0] || '1' }]); } }, fresh, h('button', {}, 'Add'))];
}
export const toTopics = () => { ui.view = 'settings'; ui.setpage = 'topics'; requestRender(); scrollTo(0, 0); };
