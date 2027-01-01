// Meals: plan what to eat; eaten meals go to the food log, ingredients to the buy list and prep to Plans.
import { baoSays } from './bao.js';
import { register, all, get, set, h, ui, range, weekStart, addDays, today, fmt, can, act, counting, toast, requestRender } from '../core.js';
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
        counting() && kcal.kcal ? `${Math.round(kcal.kcal).toLocaleString()}${kcal.missing ? '+' : ''} kcal` : lines(meal.ingredients).length ? `${lines(meal.ingredients).length} ingr.` : 'Details')),
    open && meal.title && h('div', { class: 'mealmore' },
      h('textarea', { maxlength: 5000, k: 'ing' + key, rows: 4, 'aria-label': 'Ingredients, one per line', placeholder: 'One ingredient per line, e.g. 2 eggs', value: meal.ingredients || '', onchange: e => save(id, { ingredients: e.target.value }) }),
      counting() && can('food.meal') && h('label', { class: 'aimset' }, 'kcal you’ll eat', h('input', { k: 'kcal' + key, type: 'number', min: 0, max: 20000, placeholder: kcal.kcal && !meal.kcal ? String(Math.round(kcal.kcal)) : 'Optional', value: meal.kcal || '', onchange: e => save(id, { kcal: Number(e.target.value) || 0 }) })),
      counting() && can('food.meal') && h('p', { class: 'meta' }, 'Leave kcal empty to add it up from the ingredients saved in Food.'),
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

// ---------- cook from what's home ----------
// Every meal you've given ingredients, with the fewest missing first. Each is checked against the kitchen on its own.
export function cookable() {
  if (!can('food.meals')) return [];
  const known = new Map();
  for (const m of all('meal')) if (m.title && lines(m.ingredients).length) { const k = m.title.toLowerCase().trim(), old = known.get(k); if (!old || m.date > old.date) known.set(k, m); }
  return [...known.values()].map(m => { const [f] = foodFor([{ ...m, made: false, date: today() }]), total = lines(m.ingredients).length; return { m, need: f.need, kcal: f.kcal, have: total - f.need.length, total }; })
    .filter(x => x.have > 0).sort((a, b) => a.need.length / a.total - b.need.length / b.total || a.need.length - b.need.length || a.m.date.localeCompare(b.m.date));
}
// The next lunch or dinner with nothing planned.
function freeSlot() {
  const hour = new Date().getHours();
  for (const d of range(today(), addDays(today(), 7))) for (const s of ['Lunch', 'Dinner']) if (!(d === today() && hour >= (s === 'Lunch' ? 14 : 21)) && !get(mealId(d, s))?.title) return { id: mealId(d, s), say: `${s.toLowerCase()} ${d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : 'on ' + fmt(d, { weekday: 'long' })}` };
  return null;
}
function fromHome() {
  const list = cookable(), slot = freeSlot(), shown = ui.open.cookall ? list : list.slice(0, 3);
  if (!can('food.meals') || !all('stock').length) return null;
  const plan = x => { save(slot.id, { title: x.m.title, ingredients: x.m.ingredients, kcal: x.m.kcal || 0, made: false }); toast(`${x.m.title} is ${slot.say}`, () => save(slot.id, { title: '', ingredients: '', kcal: 0 })); };
  return h('details', { class: 'block cook', open: ui.open.cook ?? true, ontoggle: e => { ui.open.cook = e.target.open; } }, h('summary', {}, 'Cook from what’s home'),
    shown.length ? h('ul', { class: 'list' }, shown.map(x => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, x.m.title), h('span', { class: 'meta' + (x.need.length ? '' : ' ready') }, x.need.length ? `You have ${x.have} of ${x.total}. Missing ${x.need.slice(0, 3).join(', ')}${x.need.length > 3 ? ` and ${x.need.length - 3} more` : ''}` : 'Everything is here'))),
      h('span', { class: 'cookdo' }, x.need.length > 0 && can('shopping.add') && h('button', { class: 'quiet', k: 'cookbuy' + x.m.title, onclick: () => { const { added } = act('shopping.add', x.need.map(text => ({ text, source: x.m.id, from: x.m.title }))); toast(added ? `${added} ${added === 1 ? 'item' : 'items'} added to your list` : 'Already on your list'); } }, 'Buy missing'),
      slot && h('button', { k: 'cook' + x.m.title, title: `Plans it for ${slot.say}`, onclick: () => plan(x) }, 'Plan it'))))) : h('p', { class: 'meta' }, 'Nothing matches yet. Give a meal its ingredients once, and it shows up here whenever you have them.'),
    list.length > 3 && h('button', { class: 'quiet', onclick: () => { ui.open.cookall = !ui.open.cookall; requestRender(); } }, ui.open.cookall ? 'Show fewer' : `${list.length - 3} more`));
}

// ---------- metrics ----------
function weekTiles(days) {
  const meals = days.flatMap(mealsOn), food = foodFor(meals), eaten = meals.filter(m => m.made).length;
  if (!meals.length) return baoSays('What are we eating this week? Dumplings are off the menu.');
  const perDay = days.map(d => meals.reduce((t, m, i) => t + (m.date === d ? food[i].kcal : 0), 0)).filter(Boolean);
  const unknown = meals.filter((m, i) => food[i].missing).length;
  const ahead = meals.map((m, i) => ({ m, need: food[i].need })).filter(x => !x.m.made && x.m.date >= today() && lines(x.m.ingredients).length);
  const need = ahead.reduce((t, x) => t + x.need.length, 0);
  return h('div', { class: 'tiles' },
    tile(`${eaten} of ${meals.length}`, 'planned meals eaten'),
    counting() && can('food.meals') && tile(perDay.length ? Math.round(perDay.reduce((t, n) => t + n, 0) / perDay.length).toLocaleString() : '–', 'kcal a day from meals', unknown > 0 && `${unknown} without full kcal`),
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
        h('thead', {}, h('tr', {}, ['Meal', 'Times', counting() && 'kcal', 'Day rating', 'Last had'].filter(Boolean).map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, rows.slice(0, ui.open.allmeals ? 200 : 8).map(r => h('tr', {}, h('td', {}, r.title), h('td', {}, String(r.times)), counting() && h('td', {}, r.kcal ? Math.round(r.kcal).toLocaleString() : '–'), h('td', {}, r.rating ? r.rating.toFixed(1) : '–'), h('td', {}, ago(r.last))))))),
      rows.length > 8 && !ui.open.allmeals && h('button', { onclick: () => { ui.open.allmeals = true; requestRender(); } }, `Show all ${rows.length}`)),
  ];
}

// Every Monday starts blank. Finished weeks are kept here.
function archive(now, target) {
  const weeks = new Map();
  for (const m of all('meal')) if (m.title && m.date < now) { const w = weekStart(m.date); weeks.set(w, [...(weeks.get(w) || []), m]); }
  const list = [...weeks].sort((a, b) => b[0].localeCompare(a[0]));
  const again = meals => {
    const before = [];
    for (const m of meals) { const date = addDays(target, (new Date(m.date) - new Date(weekStart(m.date))) / 864e5), id = mealId(date, m.slot); if (date >= today() && !get(id)?.title) { before.push(id); save(id, { title: m.title, ingredients: m.ingredients || '', kcal: m.kcal || 0, made: false }); } }
    toast(before.length ? `${before.length} meals copied` : 'Every free slot is already planned', before.length ? () => before.forEach(id => save(id, { title: '', ingredients: '', kcal: 0 })) : null);
  };
  return list.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Past weeks'), list.slice(0, ui.open.allweeks ? 200 : 4).map(([w, meals]) => {
    const days = [...new Set(meals.map(m => m.date))].sort(), rated = range(w, addDays(w, 6)).map(ratingOf).filter(Boolean);
    return h('details', { class: 'week', open: ui.open['week' + w], ontoggle: e => { ui.open['week' + w] = e.target.open; } },
      h('summary', {}, `${fmt(w, { day: 'numeric', month: 'short' })} – ${fmt(addDays(w, 6), { day: 'numeric', month: 'short' })}`, h('span', { class: 'meta' }, ` ${meals.filter(m => m.made).length} of ${meals.length} eaten${rated.length ? `, days averaged ${(rated.reduce((t, r) => t + r, 0) / rated.length).toFixed(1)}` : ''}`)),
      h('table', { class: 'full' }, h('tbody', {}, days.map(d => h('tr', {}, h('th', { scope: 'row' }, fmt(d, { weekday: 'short' })), h('td', {}, meals.filter(m => m.date === d).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)).map(m => h('div', { class: m.made ? '' : 'soft' }, `${m.slot}: ${m.title}${m.made ? '' : ' (not eaten)'}`))))))),
      h('button', { onclick: () => again(meals) }, target === now ? 'Plan these again this week' : 'Plan these again next week'));
  }), list.length > 4 && !ui.open.allweeks && h('button', { class: 'quiet', onclick: () => { ui.open.allweeks = true; requestRender(); } }, `Show all ${list.length} weeks`));
}

register({
  id: 'meals', name: 'Meals', about: 'Plan meals. Eaten ones go to your food log, and ingredients to your buy list.',
  signals: [{ id: 'meals.made', label: 'Planned meals eaten', count: d => mealsOn(d).filter(m => m.made).length }],
  actions: {
    'meals.on': mealsOn, 'meals.home': cookable,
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
  brief: date => { const m = mealsOn(date); return m.length ? m.map(x => x.title).join(', ') : 'Plan a meal'; },
  day: date => [names(), dayMeals(date)],
  report(days) {
    const meals = days.flatMap(mealsOn).filter(m => m.date <= today());
    if (!meals.length) return null;
    const eaten = meals.filter(m => m.made), slots = slotStats(), worst = slots.filter(s => s.planned >= 4).sort((a, b) => a.eaten / a.planned - b.eaten / b.planned)[0], names = new Set(eaten.map(m => m.title.toLowerCase())), best = past().filter(r => r.rated >= 3).sort((a, b) => b.rating - a.rating)[0];
    return { line: `You ate ${eaten.length} of ${meals.length} planned meals.`, facts: [eaten.length > 3 && `${names.size} different meals${names.size <= eaten.length / 3 ? '. A new one might be fun' : ''}.`, worst && worst.eaten / worst.planned < 0.6 && `${worst.slot} is the one you skip most: ${worst.eaten} of ${worst.planned} in the last 30 days.`, best && `Days with ${best.title} average ${best.rating.toFixed(1)} out of 5.`] };
  },
  view() {
    const now = weekStart(today()), start = ui.nextWeek ? addDays(now, 7) : now, days = range(start, addDays(start, 6));
    const earlier = days.filter(d => d < today()), ahead = days.filter(d => d >= today());
    const dayCard = d => h('section', { class: 'mealday' + (d === today() ? ' now' : '') }, h('h3', {}, d === today() ? 'Today' : fmt(d, { weekday: 'long' }), h('span', { class: 'meta' }, ' ' + fmt(d, { day: 'numeric', month: 'short' }))), dayMeals(d));
    return h('div', { class: 'page' }, names(),
      h('div', { class: 'bar' }, h('h2', {}, 'Meals'), h('div', { class: 'switch', role: 'group', 'aria-label': 'Week' }, [[false, 'This week'], [true, 'Next week']].map(([v, l]) => h('button', { 'aria-pressed': String(!!ui.nextWeek === v), onclick: () => { ui.nextWeek = v; requestRender(); } }, l)))),
      weekTiles(days), fromHome(),
      earlier.some(d => mealsOn(d).length) && h('details', { open: ui.open.earlier, ontoggle: e => { ui.open.earlier = e.target.open; } }, h('summary', {}, 'Earlier this week'), earlier.map(dayCard)),
      ahead.map(dayCard),
      can('shopping.add') && ahead.flatMap(mealsOn).some(m => !m.made) && h('div', { class: 'row block' }, h('button', { onclick: () => toShopping(ahead.flatMap(mealsOn).filter(m => !m.made)) }, 'Add what’s missing to my buy list')),
      archive(now, start), h('details', { class: 'block', open: ui.open.mealstats, ontoggle: e => { ui.open.mealstats = e.target.open; } }, h('summary', {}, 'Favourites and habits'), metrics()));
  },
});
