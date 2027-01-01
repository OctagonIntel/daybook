// Your library of meals: ingredients and steps saved once, then used from anywhere.
import { all, get, put, set, newId, remove, settle, h, ui, today, addDays, range, fmt, can, act, toast, requestRender } from '../core.js';
import { baoSays } from './bao.js';
import { STARTERS } from './starters.js';
import { avoided } from './meal-plan.js';

export const KINDS = { main: 'Lunch or dinner', breakfast: 'Breakfast', snack: 'Snack' };
const lines = text => (text || '').split('\n').map(s => s.trim()).filter(Boolean), same = (a, b) => a.toLowerCase().trim() === b.toLowerCase().trim();
export const recipes = () => all('recipe').filter(r => r.title).sort((a, b) => a.title.localeCompare(b.title));
export const recipeFor = title => recipes().find(r => same(r.title, title || ''));
export const starters = () => STARTERS.filter(s => !recipeFor(s.title));
export const avoiding = () => act('memory.avoid') || [];
// Saves a meal into the library; what is already there is never overwritten.
export function keep(meal) {
  const id = newId('recipe');
  set(id, { type: 'recipe', title: meal.title, kind: meal.kind || ({ Breakfast: 'breakfast', Snack: 'snack' }[meal.slot] || 'main'), ingredients: meal.ingredients || '', steps: meal.steps || '', minutes: meal.minutes || 0, kcal: meal.kcal || 0 });
  toast(`${meal.title} is in your library`, () => put({ id, patch: { deleted: true } }));
  return id;
}
const needs = list => (can('food.fit') ? act('food.fit', { before: [], pool: list }) : list.map(() => null));
const stock = (r, need) => (!need || !lines(r.ingredients).length ? '' : need.length ? `missing ${need.length} of ${lines(r.ingredients).length}` : 'everything is here');

function editor(r) {
  const k = r?.id || 'newrecipe', close = () => { ui.edit = null; requestRender(); };
  const title = h('input', { k: k + 't', required: true, maxlength: 200, placeholder: 'e.g. Sunday soup', value: r?.title || '' }), kind = h('select', { k: k + 'k', value: r?.kind || 'main' }, Object.entries(KINDS).map(([v, l]) => h('option', { value: v }, l))), minutes = h('input', { k: k + 'm', type: 'number', min: 0, max: 1440, placeholder: 'Optional', value: r?.minutes || '' });
  const ingredients = h('textarea', { k: k + 'i', rows: 5, maxlength: 5000, placeholder: 'One per line, e.g. 2 eggs', value: r?.ingredients || '' }), steps = h('textarea', { k: k + 's', rows: 5, maxlength: 20000, placeholder: 'One step per line. Optional', value: r?.steps || '' });
  return h('form', { class: 'recipeform', onsubmit: e => {
    e.preventDefault();
    const name = title.value.trim(), other = recipeFor(name);
    if (!name) return;
    if (other && other.id !== r?.id) return toast(`${other.title} is already in your library`);
    const id = r?.id || newId('recipe');
    settle(title, kind, minutes, ingredients, steps); ui.edit = null; ui.recipe = id;
    set(id, { type: 'recipe', title: name, kind: kind.value, minutes: Number(minutes.value) || 0, ingredients: ingredients.value.trim(), steps: steps.value.trim() });
  } }, h('label', {}, 'Name', title), h('div', { class: 'two' }, h('label', {}, 'For', kind), h('label', {}, 'Minutes', minutes)), h('label', {}, 'Ingredients', ingredients), h('label', {}, 'Steps', steps),
  h('div', { class: 'row' }, h('button', { class: 'primary' }, r ? 'Save' : 'Add to library'), h('button', { type: 'button', onclick: close }, 'Cancel')));
}
// One recipe, open: what you have, what to do, and a day to put it on.
function open(r, plan) {
  const need = needs([r])[0], missing = new Set(need || []), no = avoided(r, avoiding()), days = range(today(), addDays(today(), 6));
  const slot = { breakfast: 'Breakfast', snack: 'Snack' }[r.kind] || ui.recipeslot || 'Dinner';
  return h('article', { class: 'recipe' }, h('button', { class: 'quiet', onclick: () => { ui.recipe = null; requestRender(); } }, '‹ Library'), h('h3', {}, r.title), h('p', { class: 'meta' }, [KINDS[r.kind], r.minutes && `${r.minutes} min`, stock(r, need)].filter(Boolean).join(' · ')),
    no && h('p', { class: 'warn' }, `You told Bao you avoid ${no}, and this looks like it has some.`),
    h('h4', {}, 'Ingredients'), lines(r.ingredients).length ? h('ul', { class: 'ingr' }, lines(r.ingredients).map(l => h('li', { class: need && !missing.has(l) ? 'here' : '' }, l, need && !missing.has(l) && h('span', { class: 'meta' }, ' at home')))) : h('p', { class: 'meta' }, 'None yet. Add them, and I can tell you when you have everything.'),
    lines(r.steps).length > 0 && [h('h4', {}, 'Steps'), h('ol', { class: 'method' }, lines(r.steps).map(s => h('li', {}, s)))],
    h('div', { class: 'bar' }, h('h4', {}, 'Put it on a day'), (!r.kind || r.kind === 'main') && h('div', { class: 'switch', role: 'group', 'aria-label': 'Meal' }, ['Lunch', 'Dinner'].map(s => h('button', { 'aria-pressed': String(slot === s), onclick: () => { ui.recipeslot = s; requestRender(); } }, s)))),
    h('div', { class: 'chips' }, days.map(d => { const there = get(`meal:${d}:${slot}`)?.title; return h('button', { disabled: !!there, title: there ? `${there} is planned` : '', onclick: () => plan(r, d, slot) }, d === today() ? 'Today' : fmt(d, { weekday: 'short' })); })),
    h('div', { class: 'row block' }, need?.length > 0 && can('shopping.add') && h('button', { onclick: () => { const { added } = act('shopping.add', need.map(text => ({ text, source: r.id, from: r.title }))); toast(added ? `${added} ${added === 1 ? 'item' : 'items'} added to your list` : 'Already on your list'); } }, 'Buy what’s missing'),
      h('button', { onclick: () => { ui.edit = r.id; requestRender(); } }, 'Edit'), h('button', { class: 'danger', onclick: () => { ui.recipe = null; remove([r.id], `${r.title} removed from your library`); } }, 'Remove')));
}
export function library(plan) {
  const mine = recipes(), now = get(ui.recipe);
  if (ui.edit === 'newrecipe') return editor();
  if (now && ui.edit === now.id) return editor(now);
  if (now) return open(now, plan);
  const find = h('input', { k: 'recipefind', type: 'search', maxlength: 100, 'aria-label': 'Find a meal', placeholder: 'Find a meal or an ingredient', value: ui.recipefind || '', oninput: e => { ui.recipefind = e.target.value; settle(e.target); requestRender(); } });
  const q = (ui.recipefind || '').toLowerCase().trim(), fits = r => !q || `${r.title} ${r.ingredients}`.toLowerCase().includes(q), no = avoiding(), shown = mine.filter(fits), need = needs(shown), few = !ui.open.allideas && !q;
  const often = new Map(); for (const m of all('meal')) if (m.made && m.title && !recipeFor(m.title)) { const k = m.title.toLowerCase().trim(), o = often.get(k); often.set(k, { m: !o || m.date > o.m.date ? m : o.m, n: (o?.n || 0) + 1 }); }
  const cooked = [...often.values()].filter(x => x.n > 1 && fits(x.m)).sort((a, b) => b.n - a.n).slice(0, 4), ideas = starters().filter(s => fits(s) && !avoided(s, no) && !cooked.some(x => same(x.m.title, s.title))), ideaNeed = needs(ideas), order = ideas.map((s, i) => ({ s, need: ideaNeed[i] })).sort((a, b) => (a.need?.length ?? 0) - (b.need?.length ?? 0));
  return h('div', { class: 'library' }, h('div', { class: 'row steps-add' }, find, h('button', { class: 'primary', onclick: () => { ui.edit = 'newrecipe'; requestRender(); } }, 'New')),
    shown.length ? h('ul', { class: 'list' }, shown.map((r, i) => h('li', {}, h('button', { class: 'itemtext', onclick: () => { ui.recipe = r.id; requestRender(); scrollTo(0, 0); } }, h('span', { class: 'title' }, r.title), h('span', { class: 'meta' + (need[i] && !need[i].length && r.ingredients ? ' ready' : '') }, [r.minutes && `${r.minutes} min`, stock(r, need[i])].filter(Boolean).join(' · ') || KINDS[r.kind]))))) : q ? h('p', { class: 'meta' }, 'Nothing in your library matches.') : baoSays('An empty cookbook! Add one of these, or write your own.'),
    cooked.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'You make these often'), h('ul', { class: 'list' }, cooked.map(x => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, x.m.title), h('span', { class: 'meta' }, `${x.n} times`))), h('button', { k: 'keep' + x.m.title, onclick: () => keep(x.m) }, 'Save'))))),
    order.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Ideas to add'), h('ul', { class: 'list' }, (few ? order.slice(0, 5) : order).map(({ s, need: n }) => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, s.title), h('span', { class: 'meta' }, [`${s.minutes} min`, stock(s, n)].filter(Boolean).join(' · ')))), h('button', { k: 'idea' + s.title, 'aria-label': `Add ${s.title}`, onclick: () => keep(s) }, 'Add')))),
      few && order.length > 5 && h('button', { class: 'quiet', onclick: () => { ui.open.allideas = true; requestRender(); } }, `${order.length - 5} more ideas`)),
    no.length > 0 && h('p', { class: 'meta' }, `Leaving out ${no.join(', ')}, as you told Bao. He only knows ingredient names, so still check the label.`));
}
