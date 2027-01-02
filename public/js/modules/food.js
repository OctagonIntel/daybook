// Food: what you ate and its kcal, what is left at home, and what to buy.
import { register, all, on, get, getAny, put, set, newId, remove, settle, settings, counting, h, ui, today, addDays, range, daysBetween, fmt, act, toast, requestRender } from '../core.js';
import { norm, foodKey, parse, portions } from './food-text.js';
import { columns, tile } from './chart.js';
import { baoSays } from './bao.js';
import { search, barcode } from './food-library.js';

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
const MACROS = [['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']];
function kcalOf(e) {
  const out = { kcal: 0, missing: !!e.unknown || !Object.keys(e.items || {}).length, p: 0, c: 0, f: 0 };
  for (const [id, n] of Object.entries(e.items || {})) {
    const food = getAny(id);
    if (food?.kcal) out.kcal += food.kcal * n; else out.missing = true;
    for (const [m] of MACROS) out[m] += (food?.[m] || 0) * n;
  }
  return typeof e.kcal === 'number' ? { ...out, kcal: e.kcal, missing: false } : out;
}
function dayTotal(date) {
  const eaten = on('eat', date).map(kcalOf), sum = k => eaten.reduce((t, e) => t + e[k], 0);
  return { count: eaten.length, kcal: sum('kcal'), p: sum('p'), c: sum('c'), f: sum('f'), missing: eaten.filter(e => e.missing).length };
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
  return h('section', {},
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
    })) : baoSays('Nothing to buy! Tick things off here and they move to your kitchen.'));
}

// ---------- eaten ----------

// One form for both jobs: log something eaten, or add something to what's at home.
function foodForm(date) {
  const k = date ? 'eat' + date : 'home', saved = () => ui.picked?.[k];
  const name = h('input', { k: k + 'n', required: true, maxlength: 200, autocomplete: 'off', placeholder: 'Search, e.g. banana', 'aria-autocomplete': 'list' });
  const amount = h('input', { k: k + 'q', required: true, value: '1', maxlength: 12, pattern: '\\s*\\d+([.,]\\d+)?\\s*([gG]|[kK][gG]|[mM][lL]|[lL])?\\s*', title: 'A number of portions, or a weight such as 150 g' });
  const each = h('input', { k: k + 'c', type: 'number', min: 0, max: 20000, step: 'any', placeholder: saved()?.kcal ? String(saved().kcal) : 'Optional' });
  const list = h('ul', { class: 'found', hidden: true }), unit = h('span', { class: 'meta' }, saved()?.portion ? `Portion: ${saved().portion}` : 'Portions, or a weight like 150 g');
  let turn = 0;
  const choose = f => { (ui.picked ||= {})[k] = f; name.value = f.name; each.placeholder = f.kcal ? String(f.kcal) : 'Optional'; unit.textContent = f.portion ? `Portion: ${f.portion}` : 'Portions, or a weight like 150 g'; list.hidden = true; amount.focus(); amount.select(); };
  const look = async () => {
    const text = name.value.trim(), mine = ++turn;
    if (saved() && saved().name !== text) ui.picked[k] = null;
    if (text.length < 2) { list.hidden = true; return; }
    const own = all('food').filter(f => f.name.toLowerCase().includes(text.toLowerCase())).slice(0, 4), found = (await search(text)).filter(f => !own.some(o => foodKey(o.name) === foodKey(f.name)));
    if (mine !== turn || !list.isConnected) return;
    list.replaceChildren(...[...own, ...found].map(f => h('li', {}, h('button', { type: 'button', onclick: () => choose(f) }, h('span', {}, f.name), h('span', { class: 'meta' }, !counting() ? f.portion || '' : f.kcal ? `${kc(f.kcal)} kcal, ${f.portion || 'each'}` : 'saved, no kcal')))));
    list.hidden = !list.children.length;
  };
  name.addEventListener('input', look);
  const scan = h('input', { k: k + 'b', inputmode: 'numeric', maxlength: 20, placeholder: 'Number under the barcode', 'aria-label': 'Barcode' }), says = h('p', { class: 'meta', role: 'status' }, 'Looks the number up at Open Food Facts. Nothing else is sent.');
  return h('form', {
    class: 'foodform', onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) return;
      const typed = name.value.trim(), f = saved()?.name === typed ? saved() : null, id = foodId(typed), old = get(id), kcal = each.value === '' ? null : Number(each.value), ops = [];
      const size = amount.value.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)?$/i), part = { qty: Number(size[1].replace(',', '.')) || 1, unit: (size[2] || '').toLowerCase() };
      const portion = old?.portion || f?.portion || (part.unit ? `${part.qty} ${part.unit}` : ''), n = portions(part, portion);
      const fill = { ...(!old && { type: 'food', name: capital(typed), deleted: false }), ...(!old?.portion && portion && { portion }), ...(!old?.kcal && (kcal || f?.kcal) && { kcal: kcal || f.kcal }), ...(!old?.p && !old?.c && !old?.f && f?.p !== undefined && { p: f.p, c: f.c, f: f.f }) };
      if (Object.keys(fill).length) ops.push({ id, patch: fill });
      if (date) {
        const items = { [id]: n }, base = old?.kcal || fill.kcal; // a different kcal from the saved one counts for this entry only
        ops.push({ id: newId('eat'), patch: { type: 'eat', date, name: old?.name || capital(typed), items, uses: take(items), ...(kcal !== null && kcal !== base && { kcal: kcal * n }) } });
      } else {
        if (old && kcal) ops.push({ id, patch: { kcal } });
        ops.push(stockOp(id, n));
      }
      name.value = ''; amount.value = '1'; each.value = ''; if (ui.picked) ui.picked[k] = null;
      settle(name, amount, each);
      put(...ops);
    },
  }, h('div', { class: 'grow finder' }, h('label', {}, date ? 'What did you eat?' : 'Add to your kitchen', name), list), h('label', {}, 'How much', amount), counting() && h('label', {}, 'kcal per portion', each), h('button', { class: 'primary' }, date ? 'Log' : 'Add'), h('div', { class: 'full' }, unit),
  h('details', { class: 'full', open: ui.open.barcode, ontoggle: e => { ui.open.barcode = e.target.open; } }, h('summary', {}, 'From a barcode'), h('div', { class: 'row steps-add' }, scan, h('button', { type: 'button', onclick: async () => { says.textContent = 'Looking…'; document.dispatchEvent(new CustomEvent('bao', { detail: { text: 'Sniffing the barcode…' } })); try { const f = await barcode(scan.value); scan.value = ''; settle(scan); choose(f); says.textContent = `Found ${f.name}.${counting() ? ' Check the kcal against the packet.' : ''}`; } catch (err) { says.textContent = err.message; } finally { document.dispatchEvent(new CustomEvent('bao', { detail: {} })); } } }, 'Look up')), says));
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
    t.p + t.c + t.f > 0 && h('div', { class: 'macros' }, MACROS.map(([m, l]) => h('span', {}, h('strong', {}, `${Math.round(t[m])} g`), ` ${l.toLowerCase()}`, m === 'p' && settings().protein > 0 && h('span', { class: 'meta' }, ` of ${settings().protein}`)))),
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
  const macro = Object.fromEntries(MACROS.map(([m]) => [m, h('input', { k: k + m, type: 'number', min: 0, max: 5000, step: 'any', value: food[m] || '' })]));
  const count = h('input', { k: k + 'l', type: 'number', min: 0, max: 100000, step: 'any', value: level ?? '' });
  const close = () => { ui.edit = null; requestRender(); };
  return h('form', {
    class: 'foodform', onsubmit: e => {
      e.preventDefault();
      const ops = [{ id: food.id, patch: { kcal: Number(kcal.value) || 0, portion: portion.value.trim(), ...Object.fromEntries(MACROS.map(([m]) => [m, Number(macro[m].value) || 0])) } }];
      if (count.value !== '' && Number(count.value) !== level) ops.push(stockOp(food.id, Number(count.value) - (level || 0)));
      settle(kcal, portion, count, ...Object.values(macro));
      ui.edit = null;
      put(...ops);
    },
  }, h('strong', { class: 'full' }, food.name),
  counting() && h('label', {}, 'kcal per portion', kcal), h('label', {}, 'One portion is', portion), h('label', {}, 'Portions at home', count), counting() && MACROS.map(([m, l]) => h('label', {}, `${l}, g`, macro[m])),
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
  const meta = [left, days !== null && days !== undefined && level > 0 && (days < 1.5 ? 'about a day' : `about ${Math.round(days)} days`), !counting() ? food.portion && `${food.portion} each` : food.kcal ? `${kc(food.kcal)} kcal${food.portion ? ` per ${food.portion}` : ' each'}` : 'no kcal yet'].filter(Boolean).join(' · ');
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
  return h('section', {},
    home.length > 0 && h('div', { class: 'tiles' },
      tile(String(home.filter(x => x.level > 0).length), 'foods in'), tile(String(home.filter(x => x.low).length), 'low or out'),
      counting() && total > 0 && tile(kc(total), 'kcal at home', aim > 0 && `about ${show(Math.round((total / aim) * 10) / 10)} days at your target`)),
    foodForm(null),
    home.length ? h('ul', { class: 'list' }, home.map(foodRow)) : baoSays('What’s in your kitchen? Tell me, and I’ll count down as you eat it.'),
    rest.length > 0 && h('details', { open: ui.open.savedfoods, ontoggle: e => { ui.open.savedfoods = e.target.open; } }, h('summary', {}, `Other saved foods (${rest.length})`), h('ul', { class: 'list' }, rest.map(food => foodRow({ food })))));
}

register({
  id: 'shopping', // kept from when this was only a shopping list, so saved settings and items still apply
  name: 'Food', label: () => (counting() ? 'Food' : 'Kitchen'), about: 'What you ate, what’s in the cupboard, and what the market still has.',
  get signals() { return counting() ? this.counts : []; },
  counts: [
    { id: 'food.logged', label: 'Days with food logged', goalOnly: true, count: d => (on('eat', d).length ? 1 : 0) },
    { id: 'food.near', label: 'Days near your kcal target', insight: 'Within 10% of your kcal target', count: d => { const t = dayTotal(d), aim = target(); return aim && t.count && Math.abs(t.kcal - aim) <= aim / 10 ? 1 : 0; } },
  ],
  get measures() { return counting() ? [{ id: 'food.kcal', label: 'kcal a day', value: d => { const t = dayTotal(d); return t.count && !t.missing ? t.kcal : null; }, show: kc }] : []; },
  actions: {
    'food.total': d => dayTotal(d),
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
    // What each meal in the pool would still need, one at a time, once the meals before it have used up the kitchen.
    'food.fit'({ before, pool }) {
      const at = levels(), want = m => (m.ingredients || '').split('\n').filter(s => s.trim()).map(line => { const p = parse(line), food = foodNamed(p.name); return { line: line.trim(), food: food?.id, n: food && portions(p, food.portion) }; });
      const use = (m, left) => want(m).filter(x => { if (!x.food || !(left(x.food) >= x.n)) return true; at.set(x.food, at.get(x.food) - x.n); return false; });
      for (const m of before) use(m, f => at.get(f) || 0);
      return pool.map(m => { const had = new Map(at), need = use(m, f => at.get(f) || 0).map(x => x.line); for (const [f, n] of had) at.set(f, n); return need; });
    },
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
    const gaps = range(addDays(today(), -6), today()).reduce((t, d) => t + dayTotal(d).missing, 0);
    if (gaps && counting()) out.push({ next: true, text: `${gaps} food ${gaps === 1 ? 'entry' : 'entries'} this week ${gaps === 1 ? 'is' : 'are'} missing kcal, so your totals read low.`, label: 'Open Food', go: 'shopping' });
    return out;
  },
  brief: date => { const t = dayTotal(date); return t.count ? `${kc(t.kcal)} kcal` : 'Nothing logged'; },
  get day() { return counting() ? date => [totalLine(date), foodForm(date)] : undefined; },
  report(days) {
    if (!counting()) return null;
    const logged = days.filter(d => d < today()).map(d => ({ d, ...dayTotal(d) })).filter(t => t.count);
    if (logged.length < 2) return null;
    const mean = (l, k) => l.reduce((t, x) => t + x[k], 0) / l.length, aim = target(), half = Math.floor(logged.length / 2), early = mean(logged.slice(0, half), 'kcal'), late = mean(logged.slice(-half), 'kcal'), near = logged.filter(t => aim && Math.abs(t.kcal - aim) <= aim / 10).length, often = new Map();
    for (const d of days) for (const e of on('eat', d)) often.set(e.name, (often.get(e.name) || 0) + 1);
    const top = [...often].sort((a, b) => b[1] - a[1])[0], macro = logged.filter(t => t.p + t.c + t.f > 0);
    return {
      line: `About ${kc(mean(logged, 'kcal'))} kcal on the days you logged.`,
      facts: [aim > 0 && `${near} of ${logged.length} logged days were within 10% of your ${kc(aim)} target.`, half >= 4 && (Math.abs(late - early) < 75 ? 'That has been steady throughout.' : `Recently it’s ${kc(Math.abs(late - early))} a day ${late > early ? 'more' : 'less'} than at the start of this period.`), macro.length > 2 && `Typical day: ${Math.round(mean(macro, 'p'))} g protein, ${Math.round(mean(macro, 'c'))} g carbs, ${Math.round(mean(macro, 'f'))} g fat, from foods with known macros.`, top && top[1] > 2 && `Logged most: ${top[0]}, ${top[1]} times.`],
      chart: () => history(today()),
    };
  },
  view() {
    const date = ui.foodDate || today();
    const go = d => { ui.foodDate = d === today() ? null : d; requestRender(); };
    const tab = (counting() ? ui.foodTab : ui.foodTab !== 'eaten' && ui.foodTab || 'home') || 'eaten', low = atHome().filter(x => x.low).length, buying = new Set(all('shop').filter(i => !i.cleared && !i.got).map(i => norm(i.text))).size;
    return h('div', { class: 'page' },
      h('div', { class: 'bar' }, h('h2', {}, counting() ? 'Food' : 'Kitchen'), h('div', { class: 'switch', role: 'group', 'aria-label': 'Food' }, [counting() && ['eaten', 'Eaten'], ['home', low ? `At home (${low} low)` : 'At home'], ['buy', buying ? `To buy (${buying})` : 'To buy']].filter(Boolean).map(([v, l]) => h('button', { 'aria-pressed': String(tab === v), onclick: () => { ui.foodTab = v; ui.edit = null; requestRender(); } }, l)))),
      tab === 'home' ? homeSection() : tab === 'buy' ? buyList() : [
        h('div', { class: 'stepmonth' }, h('button', { class: 'quiet', 'aria-label': 'Previous day', onclick: () => go(addDays(date, -1)) }, '‹'), h('h3', {}, date === today() ? 'Today' : fmt(date, { weekday: 'long', day: 'numeric', month: 'short' })), h('button', { class: 'quiet', 'aria-label': 'Next day', onclick: () => go(addDays(date, 1)) }, '›')),
        totalLine(date), foodForm(date), eatenList(date), h('section', { class: 'block' }, history(date))]);
  },
});
