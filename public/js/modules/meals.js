// Meals: plan what to eat; send ingredients to Shopping and prep to Plans.
import { register, all, get, set, h, ui, range, weekStart, addDays, today, fmt, can, act, toast, requestRender } from '../core.js';

const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const mealId = (date, slot) => `meal:${date}:${slot}`;
const mealsOn = date => SLOTS.map(s => get(mealId(date, s))).filter(m => m?.title);
const lines = text => (text || '').split('\n').map(s => s.trim()).filter(Boolean);

function toShopping(meals) {
  const items = meals.flatMap(m => lines(m.ingredients).map(text => ({ text, date: m.date, source: m.id, from: `${m.title}, ${fmt(m.date, { weekday: 'short' })}` })));
  if (!items.length) return toast('No ingredients yet. Add them under a meal first.');
  const added = act('shopping.add', items);
  toast(added ? `${added} ${added === 1 ? 'item' : 'items'} added to Shopping` : 'Those ingredients are already on your list');
}

function slotRow(date, slot, where) {
  const id = mealId(date, slot);
  const meal = get(id) || {};
  const key = where + id;
  const open = !!ui.open[key];
  const save = patch => set(id, { type: 'meal', date, slot, ...patch });
  const made = h('input', { type: 'checkbox', k: 'made' + key, disabled: !meal.title, 'aria-label': `${slot} made`, title: 'Made it', onchange: e => save({ made: e.target.checked }) });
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
            if (title && !meal.ingredients) {
              const before = all('meal').filter(m => m.ingredients && m.id !== id && m.title?.toLowerCase() === title.toLowerCase()).sort((a, b) => b.date.localeCompare(a.date))[0];
              if (before) patch.ingredients = before.ingredients;
            }
            save(patch);
          },
        })),
      meal.title && h('button', { class: 'quiet', k: 'more' + key, 'aria-expanded': String(open), 'aria-label': `Ingredients for ${slot}: ${meal.title}`, onclick: () => { ui.open[key] = !open; requestRender(); } },
        lines(meal.ingredients).length ? `${lines(meal.ingredients).length} ingr.` : 'Ingredients')),
    open && meal.title && h('div', { class: 'mealmore' },
      h('textarea', { maxlength: 5000, k: 'ing' + key, rows: 4, 'aria-label': 'Ingredients, one per line', placeholder: 'One ingredient per line', value: meal.ingredients || '', onchange: e => save({ ingredients: e.target.value }) }),
      h('div', { class: 'row' },
        can('shopping.add') && h('button', { onclick: () => toShopping([get(id)]) }, 'Add to shopping'),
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

register({
  id: 'meals', name: 'Meals', about: 'Plan meals, then send ingredients to Shopping and prep to Plans.',
  signals: [{ id: 'meals.made', label: 'Planned meals made', count: d => mealsOn(d).filter(m => m.made).length }],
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
          can('shopping.add') && h('button', { class: 'primary', onclick: () => toShopping(days.flatMap(mealsOn)) }, 'Add week to shopping'))),
      h('div', { class: 'week' }, days.map(d => h('section', { class: 'weekday' + (d === today() ? ' now' : '') },
        h('h3', {}, fmt(d, { weekday: 'long', day: 'numeric' })), h('div', { class: 'slots' }, SLOTS.map(s => slotRow(d, s, 'w')))))));
  },
});
