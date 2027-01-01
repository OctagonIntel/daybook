// Food: what you ate and its kcal, what is left at home, and what to buy.
import { register, all, on, get, getAny, put, set, newId, remove, settle, settings, h, ui, today, addDays, range, daysBetween, fmt, act, toast, requestRender } from '../core.js';
import { norm, foodKey, parse, portions } from './food-text.js';
import { columns, tile } from './chart.js';

const foodId = name => 'food:' + foodKey(name);
const foodNamed = name => get(foodId(name));
const show = n => (Math.round(n * 100) / 100).toLocaleString();
const kc = n => Math.round(n).toLocaleString();
const target = () => Number(settings().kcal) || 0;
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- at home: everything that came in, minus everything eaten from it ----------
// Kept as separate entries rather than one number, so two devices can both change it offline.
function levels(except) {
  const at = new Map();
  for (const s of all('stock')) at.set(s.food, (at.get(s.food) || 0) + s.n);
  for (const e of all('eat')) if (e.id !== except) for (const [f, n] of Object.entries(e.uses || {})) if (at.has(f)) at.set(f, at.get(f) - n);
  for (const [f, n] of at) if (get(f)) at.set(f, Math.max(0, Math.round(n * 100) / 100)); else at.delete(f);
  return at;
}
function take(items, except) {
  const at = levels(except);
  return Object.fromEntries(Object.entries(items).map(([f, n]) => [f, Math.min(n, at.get(f) || 0)]).filter(([, n]) => n > 0));
}
const stockOp = (food, n, id = newId('stock')) => ({ id: id.slice(0, 300), patch: { type: 'stock', food, n, date: today(), deleted: false } });
// Days a food will last at the rate it was eaten over the last two weeks.
function lasts(food, level, eaten) {
  const mine = eaten.filter(e => e.items?.[food]);
  if (mine.length < 3) return null;
  const days = Math.max(4, daysBetween(mine.reduce((a, e) => (e.date < a ? e.date : a), today()), today()) + 1);
  return level / (mine.reduce((t, e) => t + e.items[food], 0) / days);
}
function atHome() {
  const eaten = range(addDays(today(), -13), today()).flatMap(d => on('eat', d));
  const came = new Map();
  for (const s of all('stock')) if (s.n > 0) came.set(s.food, (came.get(s.food) || 0) + s.n);
  return [...levels()].map(([id, level]) => {
    const days = lasts(id, level, eaten);
    return { food: get(id), level, days, low: !level || (level <= 1 && came.get(id) > 1) || (days !== null && days <= 2) };
  }).sort((a, b) => b.low - a.low || a.food.name.localeCompare(b.food.name));
}

// ---------- kcal ----------
function kcalOf(e) {
  if (typeof e.kcal === 'number') return { kcal: e.kcal, missing: false };
  let kcal = 0, missing = !!e.unknown || !Object.keys(e.items || {}).length;
  for (const [f, n] of Object.entries(e.items || {})) { const each = getAny(f)?.kcal; if (each) kcal += each * n; else missing = true; }
  return { kcal, missing };
}
function dayTotal(date) {
  const eaten = on('eat', date).map(kcalOf);
  return { count: eaten.length, kcal: eaten.reduce((t, e) => t + e.kcal, 0), missing: eaten.filter(e => e.missing).length };
}
function ingredients(meal) {
  const items = {};
  let unknown = 0;
  for (const line of (meal.ingredients || '').split('\n').filter(s => s.trim())) {
    const p = parse(line), food = foodNamed(p.name);
    if (food) items[food.id] = (items[food.id] || 0) + portions(p, food.portion); else unknown++;
  }
  return { items, unknown };
}

// ---------- to buy ----------
function buy(items, got) {
  const ops = [], made = new Set();
  for (const i of items) {
    ops.push({ id: i.id, patch: { got } });
    const stock = `stock:${i.id}`.slice(0, 300);
    if (!got) { if (get(stock)) ops.push({ id: stock, patch: { deleted: true } }); continue; }
    const p = parse(i.text), id = foodId(p.name);
    let portion = get(id)?.portion;
    if (!get(id) && p.unit) portion = `${p.qty} ${p.unit}`;
    if (!get(id) && !made.has(id)) { made.add(id); ops.push({ id, patch: { type: 'food', name: capital(p.name), portion: portion || '', deleted: false } }); }
    ops.push(stockOp(id, portions(p, portion), stock));
  }
  put(...ops);
  if (got) toast(`Added to what’s at home`);
}
const listed = food => all('shop').some(i => !i.cleared && !i.got && foodId(parse(i.text).name) === food.id);

function buyList() {
  const groups = new Map();
  for (const i of all('shop')) if (!i.cleared) groups.set(norm(i.text), [...(groups.get(norm(i.text)) || []), i]);
  const list = [...groups.values()].map(items => ({ items, text: items[0].text, got: items.every(i => i.got), from: items.map(i => i.from).filter(Boolean).join(' · ') }))
    .sort((a, b) => a.got - b.got || a.text.localeCompare(b.text));
  const got = list.filter(g => g.got);
  const text = h('input', { k: 'shopnew', 'aria-label': 'Item to buy', placeholder: 'e.g. 6 eggs', maxlength: 200 });
  return h('section', { class: 'block' },
    h('div', { class: 'bar' }, h('h3', {}, 'To buy'),
      got.length > 0 && h('button', { onclick: () => put(...got.flatMap(g => g.items).map(i => ({ id: i.id, patch: { cleared: true } }))) }, `Clear ${got.length} bought`)),
    h('form', { class: 'row add', onsubmit: e => { e.preventDefault(); const v = text.value.trim(); if (!v) return; text.value = ''; settle(text); set(newId('shop'), { type: 'shop', text: v, got: false }); } },
      text, h('button', { class: 'primary' }, 'Add')),
    list.length ? h('ul', { class: 'list' }, list.map(g => {
      const box = h('input', { type: 'checkbox', k: 'got' + norm(g.text), 'aria-label': `Bought: ${g.text}`, onchange: e => buy(g.items, e.target.checked) });
      box.checked = g.got;
      return h('li', { class: g.got ? 'done' : '' },
        h('label', { class: 'itemtext' }, box, h('span', {}, h('span', { class: 'title' }, g.text + (g.items.length > 1 ? ` ×${g.items.length}` : '')), h('span', { class: 'meta' }, g.from))),
        h('button', { class: 'quiet', 'aria-label': `Remove ${g.text}`, onclick: () => remove(g.items.map(i => i.id), `${g.text} removed`) }, '×'));
    })) : h('p', { class: 'empty' }, 'Nothing to buy. Ticking an item here adds it to what you have at home.'));
}

// ---------- eaten ----------
const foodNames = () => h('datalist', { id: 'foodnames' }, all('food').map(f => f.name).sort().map(n => h('option', { value: n })));

function eatForm(date) {
  const k = 'eat' + date;
  const name = h('input', {
    k: k + 'n', list: 'foodnames', required: true, maxlength: 200, autocomplete: 'off', placeholder: 'e.g. Banana',
    onchange: () => { const f = foodNamed(name.value); each.placeholder = f?.kcal ? String(f.kcal) : 'Optional'; },
  });
  const n = h('input', { k: k + 'q', type: 'number', min: 0.01, max: 1000, step: 'any', required: true, value: 1 });
  const each = h('input', { k: k + 'c', type: 'number', min: 0, max: 20000, step: 'any', placeholder: 'Optional' });
  return h('form', {
    class: 'foodform', onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) return;
      const id = foodId(name.value), old = get(id), qty = Number(n.value), kcal = each.value === '' ? null : Number(each.value), ops = [];
      if (!old) ops.push({ id, patch: { type: 'food', name: capital(name.value.trim()), portion: '', kcal: kcal || 0, deleted: false } });
      else if (!old.kcal && kcal) ops.push({ id, patch: { kcal } });
      const items = { [id]: qty };
      // A different kcal from the saved one counts for this entry only.
      const own = kcal !== null && (kcal === 0 || (old?.kcal && old.kcal !== kcal)) ? { kcal: kcal * qty } : {};
      ops.push({ id: newId('eat'), patch: { type: 'eat', date, name: old?.name || capital(name.value.trim()), items, uses: take(items), ...own } });
      name.value = ''; n.value = 1; each.value = '';
      settle(name, n, each);
      put(...ops);
    },
  }, h('label', { class: 'grow' }, 'Food', name), h('label', {}, 'Portions', n), h('label', {}, 'kcal each', each), h('button', { class: 'primary' }, 'Log'));
}
function eatenList(date) {
  const planned = (act('meals.on', date) || []).filter(m => !m.made);
  const eaten = on('eat', date);
  return (eaten.length + planned.length) > 0 && h('ul', { class: 'list' },
    eaten.map(e => {
      const k = kcalOf(e), [only] = Object.values(e.items || {});
      const meta = [e.slot || (only !== 1 && only && `${show(only)} portions`), k.missing && (k.kcal ? 'some kcal missing' : 'no kcal yet')].filter(Boolean).join(' · ');
      return h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, e.name), h('span', { class: 'meta' }, meta))),
        h('span', { class: 'count' }, k.missing && !k.kcal ? '–' : `${kc(k.kcal)} kcal`),
        h('button', {
          class: 'quiet', 'aria-label': `Remove ${e.name}`, onclick: () => {
            if (!e.meal || act('meals.made', { id: e.meal, made: false }) === undefined) return remove([e.id], `${e.name} removed`);
            toast(`${e.name} unticked`, () => act('meals.made', { id: e.meal, made: true }));
          },
        }, '×'));
    }),
    planned.map(m => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title soft' }, m.title), h('span', { class: 'meta' }, `${m.slot}, planned`))),
      h('button', { 'aria-label': `Ate ${m.title}`, onclick: () => act('meals.made', { id: m.id, made: true }) }, 'Ate it'))));
}
function totalLine(date) {
  const t = dayTotal(date), aim = target(), gap = aim - t.kcal;
  return h('div', {},
    h('p', { class: 'kcal' }, h('strong', {}, kc(t.kcal)), ' kcal', aim > 0 && h('span', { class: 'meta' }, gap >= 0 ? `${kc(gap)} left of ${kc(aim)}` : `${kc(-gap)} over ${kc(aim)}`)),
    aim > 0 && h('div', { class: 'meter', role: 'progressbar', 'aria-label': 'kcal eaten', 'aria-valuemin': 0, 'aria-valuemax': aim, 'aria-valuenow': Math.min(aim, Math.round(t.kcal)), vars: { pct: Math.min(100, (t.kcal / aim) * 100) + '%' } }),
    t.missing > 0 && h('p', { class: 'meta' }, `${t.missing} ${t.missing === 1 ? 'entry has' : 'entries have'} no full kcal, so the real total is higher.`));
}
function history(end) {
  const days = range(addDays(end, -13), end), aim = target();
  const list = days.map(d => ({ d, ...dayTotal(d) })), logged = list.filter(x => x.count && x.d !== today());
  const name = d => (d === today() ? 'Today' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }));
  if (!logged.length) return null;
  return columns({
    id: 'kcal', aim: aim > 0 && { n: aim, text: `Target ${kc(aim)}` },
    items: list.map(x => ({ key: x.d, tick: x.d === today() ? 'Today' : fmt(x.d, { day: 'numeric', month: 'short' }), n: x.count ? x.kcal : null, kind: x.d === end ? 'current' : '', say: `${name(x.d)}: ${x.count ? `${kc(x.kcal)} kcal${x.missing ? ', some missing' : ''}` : 'nothing logged'}` })),
    summary: `Average ${kc(logged.reduce((t, x) => t + x.kcal, 0) / logged.length)} kcal over ${logged.length} logged ${logged.length === 1 ? 'day' : 'days'}, not counting today`,
  });
}

// ---------- at home ----------
function foodEdit(food, level) {
  const k = food.id;
  const kcal = h('input', { k: k + 'c', type: 'number', min: 0, max: 20000, step: 'any', value: food.kcal || '' });
  const portion = h('input', { k: k + 'p', maxlength: 40, placeholder: 'e.g. 100 g', value: food.portion || '' });
  const count = h('input', { k: k + 'l', type: 'number', min: 0, max: 100000, step: 'any', value: level ?? '' });
  const close = () => { ui.edit = null; requestRender(); };
  return h('form', {
    class: 'foodform', onsubmit: e => {
      e.preventDefault();
      const ops = [{ id: food.id, patch: { kcal: Number(kcal.value) || 0, portion: portion.value.trim() } }];
      if (count.value !== '' && Number(count.value) !== level) ops.push(stockOp(food.id, Number(count.value) - (level || 0)));
      settle(kcal, portion, count);
      ui.edit = null;
      put(...ops);
    },
  }, h('strong', { class: 'full' }, food.name),
  h('label', {}, 'kcal per portion', kcal), h('label', {}, 'One portion is', portion), h('label', {}, 'Portions at home', count),
  h('div', { class: 'row full' }, h('button', { class: 'primary' }, 'Save'), h('button', { type: 'button', onclick: close }, 'Cancel'),
    h('button', {
      type: 'button', class: 'danger', onclick: () => {
        ui.edit = null;
        const empty = level ? [stockOp(food.id, -level)] : [];
        put({ id: food.id, patch: { deleted: true } }, ...empty);
        toast(`${food.name} deleted`, () => put({ id: food.id, patch: { deleted: false } }, ...empty.map(o => ({ id: o.id, patch: { deleted: true } }))));
      },
    }, 'Delete')));
}
function foodRow({ food, level, days, low }) {
  if (ui.edit === food.id) return h('li', { class: 'editing' }, foodEdit(food, level));
  const left = level === undefined ? '' : level ? `${show(level)} left` : 'None left';
  const meta = [left, days !== null && days !== undefined && level > 0 && (days < 1.5 ? 'about a day' : `about ${Math.round(days)} days`), food.kcal ? `${kc(food.kcal)} kcal${food.portion ? ` per ${food.portion}` : ' each'}` : 'no kcal yet'].filter(Boolean).join(' · ');
  return h('li', {},
    h('button', { class: 'itemtext', 'aria-label': `Edit ${food.name}`, onclick: () => { ui.edit = food.id; requestRender(); } }, h('span', { class: 'title' }, food.name, low && h('span', { class: 'tag' }, level ? 'Low' : 'Out')), h('span', { class: 'meta' }, meta)),
    low && (listed(food) ? h('span', { class: 'meta' }, 'On list') : h('button', { 'aria-label': `Buy ${food.name}`, onclick: () => { set(newId('shop'), { type: 'shop', text: food.name, got: false }); toast(`${food.name} added to your list`); } }, 'Buy')),
    level !== undefined && h('div', { class: 'stepper' },
      h('button', { 'aria-label': `One less ${food.name}`, disabled: !level, onclick: () => put(stockOp(food.id, -Math.min(1, level))) }, '−'),
      h('button', { 'aria-label': `One more ${food.name}`, onclick: () => put(stockOp(food.id, 1)) }, '+')));
}
function homeSection() {
  const home = atHome(), have = new Set(home.map(x => x.food.id)), rest = all('food').filter(f => !have.has(f.id)).sort((a, b) => a.name.localeCompare(b.name));
  const total = home.reduce((t, x) => t + x.level * (x.food.kcal || 0), 0), aim = target();
  const name = h('input', { k: 'homen', list: 'foodnames', required: true, maxlength: 200, autocomplete: 'off', placeholder: 'e.g. Eggs' });
  const n = h('input', { k: 'homeq', type: 'number', min: 0.01, max: 100000, step: 'any', required: true, value: 1 });
  const each = h('input', { k: 'homec', type: 'number', min: 0, max: 20000, step: 'any', placeholder: 'Optional' });
  return h('section', { class: 'block' }, h('h3', {}, 'At home'),
    home.length > 0 && h('div', { class: 'tiles' },
      tile(String(home.filter(x => x.level > 0).length), 'foods in'), tile(String(home.filter(x => x.low).length), 'low or out'),
      total > 0 && tile(kc(total), 'kcal at home', aim > 0 && `about ${show(Math.round((total / aim) * 10) / 10)} days at your target`)),
    h('form', {
      class: 'foodform', onsubmit: e => {
        e.preventDefault();
        if (!name.value.trim()) return;
        const id = foodId(name.value), kcal = Number(each.value), old = get(id);
        const patch = { ...(old ? {} : { type: 'food', name: capital(name.value.trim()), portion: '', deleted: false }), ...(kcal ? { kcal } : {}) };
        const ops = [...(Object.keys(patch).length ? [{ id, patch }] : []), stockOp(id, Number(n.value))];
        name.value = ''; n.value = 1; each.value = '';
        settle(name, n, each);
        put(...ops);
      },
    }, h('label', { class: 'grow' }, 'Food', name), h('label', {}, 'Portions', n), h('label', {}, 'kcal each', each), h('button', { class: 'primary' }, 'Add')),
    home.length ? h('ul', { class: 'list' }, home.map(foodRow)) : h('p', { class: 'empty' }, 'Add what’s in your kitchen. Logging a food, or ticking a meal that uses it, takes it off here.'),
    rest.length > 0 && h('details', { open: ui.open.savedfoods, ontoggle: e => { ui.open.savedfoods = e.target.open; } }, h('summary', {}, `Other saved foods (${rest.length})`), h('ul', { class: 'list' }, rest.map(food => foodRow({ food })))));
}

register({
  id: 'shopping', // kept from when this was only a shopping list, so saved settings and items still apply
  name: 'Food', about: 'Log what you eat in kcal, track what’s at home, and keep a list to buy.',
  signals: [
    { id: 'food.logged', label: 'Days with food logged', goalOnly: true, count: d => (on('eat', d).length ? 1 : 0) },
    { id: 'food.near', label: 'Days near your kcal target', insight: 'Within 10% of your kcal target', count: d => { const t = dayTotal(d), aim = target(); return aim && t.count && Math.abs(t.kcal - aim) <= aim / 10 ? 1 : 0; } },
  ],
  measures: [{ id: 'food.kcal', label: 'kcal a day', value: d => { const t = dayTotal(d); return t.count && !t.missing ? t.kcal : null; }, show: kc }],
  actions: {
    // Returns how many were new, and how many you already have. Anything already listed for that meal is left alone.
    'shopping.add'(items) {
      const ops = new Map(), at = levels();
      let home = 0;
      for (const i of items) {
        const id = `shop:${i.source}:${norm(i.text)}`.slice(0, 300), old = getAny(id), p = parse(i.text), food = foodNamed(p.name);
        const need = food && portions(p, food.portion);
        if (food && at.get(food.id) >= need) { at.set(food.id, at.get(food.id) - need); home++; continue; }
        if (!old || old.deleted) ops.set(id, { id, patch: { type: 'shop', text: i.text, from: i.from, got: false, cleared: false, deleted: false } });
      }
      if (ops.size) put(...ops.values());
      return { added: ops.size, home };
    },
    // Keeps the food log in step with a planned meal's tick.
    'food.meal'(meal) {
      const id = `eat:${meal.id}`;
      if (!meal.made || !meal.title) { if (get(id)) set(id, { deleted: true }); return; }
      const { items, unknown } = ingredients(meal);
      set(id, { type: 'eat', date: meal.date, slot: meal.slot, meal: meal.id, name: meal.title, kcal: meal.kcal || null, items, unknown, uses: take(items, id), deleted: false });
    },
    // For each meal, in order: its kcal, and the ingredients you'd still need to buy.
    'food.meals'(meals) {
      const at = levels();
      return meals.map(m => {
        const { kcal, missing } = kcalOf({ kcal: m.kcal || null, ...ingredients(m) }), need = [];
        if (!m.made && m.date >= today()) for (const line of (m.ingredients || '').split('\n').filter(s => s.trim())) {
          const p = parse(line), food = foodNamed(p.name), n = food && portions(p, food.portion);
          if (food && at.get(food.id) >= n) at.set(food.id, at.get(food.id) - n); else need.push(line.trim());
        }
        return { kcal, missing, need };
      });
    },
  },
  insights() {
    const out = [], low = atHome().filter(x => x.low && !listed(x.food));
    if (low.length) out.push({ next: true, text: `Running low: ${low.slice(0, 4).map(x => x.food.name).join(', ')}${low.length > 4 ? ` and ${low.length - 4} more` : ''}.`, label: 'Add to list', run: () => { put(...low.map(x => ({ id: newId('shop'), patch: { type: 'shop', text: x.food.name, got: false } }))); toast('Added to your list'); } });
    const avg = (a, b) => { const days = range(addDays(today(), a), addDays(today(), b)).map(dayTotal).filter(t => t.count); return days.length >= 4 ? days.reduce((t, d) => t + d.kcal, 0) / days.length : 0; };
    const now = avg(-7, -1), before = avg(-14, -8), aim = target();
    if (now) out.push({ weight: 2, text: `You averaged ${kc(now)} kcal a day over the last 7 days${before ? `, ${Math.abs(now - before) < 50 ? 'about the same as' : `${kc(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than`} the week before` : ''}${aim ? `. Your target is ${kc(aim)}` : ''}.` });
    const gaps = range(addDays(today(), -6), today()).reduce((t, d) => t + dayTotal(d).missing, 0);
    if (gaps) out.push({ next: true, text: `${gaps} food ${gaps === 1 ? 'entry' : 'entries'} this week ${gaps === 1 ? 'is' : 'are'} missing kcal, so your totals read low.`, label: 'Open Food', go: 'shopping' });
    return out;
  },
  day: date => h('section', { class: 'block' }, h('h3', {}, 'Food eaten'), foodNames(), totalLine(date), eatForm(date)),
  view() {
    const date = ui.foodDate || today();
    const go = d => { ui.foodDate = d === today() ? null : d; requestRender(); };
    return h('div', { class: 'page' }, foodNames(),
      h('div', { class: 'bar' },
        h('div', { class: 'stepmonth' }, h('button', { class: 'quiet', 'aria-label': 'Previous day', onclick: () => go(addDays(date, -1)) }, '‹'),
          h('h2', {}, date === today() ? 'Today' : fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })),
          h('button', { class: 'quiet', 'aria-label': 'Next day', onclick: () => go(addDays(date, 1)) }, '›')),
        h('label', { class: 'aimset' }, 'Daily target', h('input', { k: 'kcalaim', type: 'number', min: 0, max: 20000, step: 50, placeholder: 'kcal', value: target() || '', onchange: e => set('settings', { type: 'settings', kcal: Number(e.target.value) || 0 }) }))),
      totalLine(date), eatForm(date), eatenList(date) || h('p', { class: 'empty' }, 'Nothing logged for this day yet.'),
      history(date), homeSection(), buyList());
  },
});
