// Meals: plan what to eat; eaten meals go to the food log, ingredients to the buy list and prep to Plans.
import { register, all, get, set, h, ui, range, weekStart, addDays, today, fmt, can, act, toast, requestRender } from '../core.js';
import { ratingOf } from './rating.js';
import { tile } from './chart.js';

const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const mealId = (date, slot) => `meal:${date}:${slot}`;
const mealsOn = date => SLOTS.map(s => get(mealId(date, s))).filter(m => m?.title);
const lines = text => (text || '').split('\n').map(s => s.trim()).filter(Boolean);

function toShopping(meals) {
  const items = meals.flatMap(m => lines(m.ingredients).map(text => ({ text, date: m.date, source: m.id, from: `${m.title}, ${fmt(m.date, { weekday: 'short' })}` })));
  if (!items.length) return toast('No ingredients yet. Add them under a meal first.');
  const { added, home } = act('shopping.add', items);
  toast([added ? `${added} ${added === 1 ? 'item' : 'items'} added to your list` : 'Nothing new to buy', home && `${home} already at home`].filter(Boolean).join(', '));
}

const save = (id, patch) => {
  const [, date, slot] = id.split(':');
  set(id, { type: 'meal', date, slot, ...patch });
  act('food.meal', get(id));
};
const foodFor = meals => act('food.meals', meals) || meals.map(() => ({ kcal: 0, need: [] }));

function slotRow(date, slot, where) {
  const id = mealId(date, slot);
  const meal = get(id) || {};
  const key = where + id;
  const open = !!ui.open[key];
  const kcal = meal.title ? foodFor([meal])[0] : {};
  const made = h('input', { type: 'checkbox', k: 'made' + key, disabled: !meal.title, 'aria-label': `${slot} eaten`, title: 'Eaten', onchange: e => save(id, { made: e.target.checked }) });
  made.checked = !!meal.made;
  return h('div', { class: 'meal' + (meal.made ? ' done' : '') },
    h('div', { class: 'mealtop' }, made,
      h('label', {}, h('span', {}, slot),
        h('input', {
          k: key, list: 'mealnames', maxlength: 200, autocomplete: 'off', placeholder: 'Plan a meal', value: meal.title || '',
          onchange: e => {
            const title = e.target.value.trim();
            const patch = { title };
            if (!title) patch.made = false;
            // A meal you've planned before brings its ingredients along.
            if (title && !meal.ingredients && !meal.kcal) {
              const before = all('meal').filter(m => (m.ingredients || m.kcal) && m.id !== id && m.title?.toLowerCase() === title.toLowerCase()).sort((a, b) => b.date.localeCompare(a.date))[0];
              if (before) Object.assign(patch, { ingredients: before.ingredients || '', kcal: before.kcal || 0 });
            }
            save(id, patch);
          },
        })),
      meal.title && h('button', { class: 'quiet', k: 'more' + key, 'aria-expanded': String(open), 'aria-label': `Details for ${slot}: ${meal.title}`, onclick: () => { ui.open[key] = !open; requestRender(); } },
        kcal.kcal ? `${Math.round(kcal.kcal).toLocaleString()}${kcal.missing ? '+' : ''} kcal` : lines(meal.ingredients).length ? `${lines(meal.ingredients).length} ingr.` : 'Details')),
    open && meal.title && h('div', { class: 'mealmore' },
      h('textarea', { maxlength: 5000, k: 'ing' + key, rows: 4, 'aria-label': 'Ingredients, one per line', placeholder: 'One ingredient per line, e.g. 2 eggs', value: meal.ingredients || '', onchange: e => save(id, { ingredients: e.target.value }) }),
      can('food.meal') && h('label', { class: 'aimset' }, 'kcal you’ll eat', h('input', { k: 'kcal' + key, type: 'number', min: 0, max: 20000, placeholder: kcal.kcal && !meal.kcal ? String(Math.round(kcal.kcal)) : 'Optional', value: meal.kcal || '', onchange: e => save(id, { kcal: Number(e.target.value) || 0 }) })),
      can('food.meal') && h('p', { class: 'meta' }, 'Leave kcal empty to add it up from the ingredients saved in Food.'),
      h('div', { class: 'row' },
        can('shopping.add') && h('button', { onclick: () => toShopping([get(id)]) }, 'Add to buy list'),
        can('plans.add') && h('button', {
          onclick: () => {
            act('plans.add', { id: `plan:prep:${id}`, title: `Prep ${meal.title}`, date: addDays(date, -1) });
            toast(`Prep planned for ${fmt(addDays(date, -1), { weekday: 'long' })}`);
          },
        }, 'Plan prep the day before'))));
}

const names = () => h('datalist', { id: 'mealnames' }, [...new Set(all('meal').map(m => m.title).filter(Boolean))].sort().map(n => h('option', { value: n })));

// The day panel lists only meals in use; the rest wait as buttons.
function dayMeals(date) {
  const shown = s => get(mealId(date, s))?.title || ui.open['slot' + mealId(date, s)];
  const rest = SLOTS.filter(s => !shown(s));
  return [SLOTS.filter(shown).map(s => slotRow(date, s, 'd')),
    rest.length > 0 && h('div', { class: 'chips' }, rest.map(s => h('button', {
      onclick: () => {
        ui.open['slot' + mealId(date, s)] = true;
        requestRender();
        setTimeout(() => document.querySelector(`[data-k="d${mealId(date, s)}"]`)?.focus(), 50);
      },
    }, `+ ${s}`)))];
}

// ---------- metrics ----------
function weekTiles(days) {
  const meals = days.flatMap(mealsOn), food = foodFor(meals), eaten = meals.filter(m => m.made).length;
  if (!meals.length) return h('p', { class: 'empty' }, 'Plan a few meals and this week’s numbers show here.');
  const perDay = days.map(d => meals.reduce((t, m, i) => t + (m.date === d ? food[i].kcal : 0), 0)).filter(Boolean);
  const unknown = meals.filter((m, i) => food[i].missing).length;
  const ahead = meals.map((m, i) => ({ m, need: food[i].need })).filter(x => !x.m.made && x.m.date >= today() && lines(x.m.ingredients).length);
  const need = ahead.reduce((t, x) => t + x.need.length, 0);
  return h('div', { class: 'tiles' },
    tile(`${eaten} of ${meals.length}`, 'planned meals eaten'),
    can('food.meals') && tile(perDay.length ? Math.round(perDay.reduce((t, n) => t + n, 0) / perDay.length).toLocaleString() : '–', 'kcal a day from meals', unknown > 0 && `${unknown} without full kcal`),
    can('food.meals') && ahead.length > 0 && tile(`${ahead.filter(x => !x.need.length).length} of ${ahead.length}`, 'ready to cook', need > 0 && `${need} ${need === 1 ? 'ingredient' : 'ingredients'} missing`));
}
// Every meal from the last 90 days, grouped by name.
function past() {
  const groups = new Map();
  for (const m of all('meal')) if (m.title && m.made && m.date <= today() && m.date > addDays(today(), -90)) {
    const k = m.title.toLowerCase().trim();
    groups.set(k, [...(groups.get(k) || []), m]);
  }
  return [...groups.values()].map(list => {
    list.sort((a, b) => b.date.localeCompare(a.date));
    const rated = list.map(m => ratingOf(m.date)).filter(Boolean);
    return { title: list[0].title, times: list.length, last: list[0].date, kcal: foodFor([list[0]])[0].kcal, rated: rated.length, rating: rated.length ? rated.reduce((t, r) => t + r, 0) / rated.length : 0 };
  }).sort((a, b) => b.times - a.times || b.last.localeCompare(a.last));
}
const slotStats = () => SLOTS.map(slot => {
  const list = range(addDays(today(), -30), addDays(today(), -1)).map(d => get(mealId(d, slot))).filter(m => m?.title);
  return { slot, planned: list.length, eaten: list.filter(m => m.made).length };
}).filter(s => s.planned);

function metrics() {
  const rows = past(), slots = slotStats();
  const ago = d => { const n = Math.round((new Date(today()) - new Date(d)) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`; };
  return [
    slots.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Do your plans stick?'), h('p', { class: 'meta' }, 'Planned meals you ticked as eaten, last 30 days'),
      slots.map(s => h('div', { class: 'barrow' }, h('span', {}, s.slot), h('div', { class: 'track' }, h('div', { class: 'fill plain', vars: { pct: (s.eaten / s.planned) * 100 + '%' } })), h('span', { class: 'count' }, `${s.eaten} of ${s.planned}`)))),
    rows.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Your meals, last 90 days'),
      h('div', { class: 'scroll' }, h('table', { class: 'full' },
        h('thead', {}, h('tr', {}, ['Meal', 'Times', 'kcal', 'Day rating', 'Last had'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, rows.slice(0, ui.open.allmeals ? 200 : 8).map(r => h('tr', {}, h('td', {}, r.title), h('td', {}, String(r.times)), h('td', {}, r.kcal ? Math.round(r.kcal).toLocaleString() : '–'), h('td', {}, r.rating ? r.rating.toFixed(1) : '–'), h('td', {}, ago(r.last))))))),
      rows.length > 8 && !ui.open.allmeals && h('button', { onclick: () => { ui.open.allmeals = true; requestRender(); } }, `Show all ${rows.length}`)),
  ];
}

register({
  id: 'meals', name: 'Meals', about: 'Plan meals. Eaten ones go to your food log, and ingredients to your buy list.',
  signals: [{ id: 'meals.made', label: 'Planned meals eaten', count: d => mealsOn(d).filter(m => m.made).length }],
  actions: {
    'meals.on': mealsOn,
    'meals.made'({ id, made }) { if (get(id)) save(id, { made }); return true; },
  },
  insights() {
    const out = [], soon = range(today(), addDays(today(), 2)).flatMap(mealsOn).filter(m => !m.made && lines(m.ingredients).length);
    const short = foodFor(soon).map((f, i) => ({ m: soon[i], need: f.need })).filter(x => x.need.length);
    if (short.length && can('shopping.add')) out.push({ next: true, text: `${short[0].m.title} (${short[0].m.date === today() ? 'today' : fmt(short[0].m.date, { weekday: 'long' })}) needs ${short[0].need.slice(0, 3).join(', ')}${short[0].need.length > 3 ? ` and ${short[0].need.length - 3} more` : ''}.`, label: 'Add to list', run: () => toShopping([short[0].m]) });
    for (const s of slotStats()) if (s.planned >= 5 && s.eaten / s.planned < 0.5) out.push({ weight: 2, text: `You ate ${s.eaten} of the ${s.planned} ${s.slot.toLowerCase()} meals you planned in the last 30 days.` });
    const best = past().filter(r => r.rated >= 3).sort((a, b) => b.rating - a.rating)[0];
    if (best) out.push({ weight: 1, text: `Days with ${best.title} average ${best.rating.toFixed(1)} out of 5, your highest for a meal you’ve had ${best.times} times.` });
    return out;
  },
  marks: date => mealsOn(date).map(m => ({ kind: 'meal', text: m.title, done: m.made })),
  day: date => h('section', { class: 'block' }, h('h3', {}, 'Meals'), names(), dayMeals(date)),
  view() {
    const start = weekStart(ui.mealDate || ui.date);
    const days = range(start, addDays(start, 6));
    const go = d => { ui.mealDate = d; requestRender(); };
    return h('div', { class: 'page wide' }, names(),
      h('div', { class: 'bar' },
        h('h2', {}, `${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(days[6], { day: 'numeric', month: 'short' })}`),
        h('div', { class: 'row' },
          h('button', { 'aria-label': 'Previous week', onclick: () => go(addDays(start, -7)) }, '‹'),
          h('button', { onclick: () => go(today()) }, 'This week'),
          h('button', { 'aria-label': 'Next week', onclick: () => go(addDays(start, 7)) }, '›'),
          can('shopping.add') && h('button', { class: 'primary', onclick: () => toShopping(days.flatMap(mealsOn)) }, 'Add week to buy list'))),
      weekTiles(days),
      h('div', { class: 'week' }, days.map(d => h('section', { class: 'weekday' + (d === today() ? ' now' : '') },
        h('h3', {}, fmt(d, { weekday: 'long', day: 'numeric' })), h('div', { class: 'slots' }, SLOTS.map(s => slotRow(d, s, 'w')))))),
      metrics());
  },
});
