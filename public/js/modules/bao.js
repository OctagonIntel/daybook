// Bao: a dumpling who walks your goals with you. Steps done on time earn something silly to wear.
import { P, L, baoArt, DOUGHS, CHEEKS } from '../bao-art.js';
import { occasion } from '../occasion.js';
import { TRICKS, played, learned, upNext, perform } from '../tricks.js';
import { BUNS } from './study-clock.js';
import { register, all, get, set, newId, remove, h, svg, ui, settings, today, fmt, daysBetween, act, can, toast, requestRender } from '../core.js';

// Drawn in a 100 x 100 box; the head's top is near y = 30. where: head, face or body.
const TREASURES = [
  { id: 'cone', name: 'a traffic cone', where: 'head', art: [P('M50 2 62 31H38z', '#dd8257'), P('M45 15h10l2.500 6h-15z', '#fff'), P('M31 29h38v5H31z', '#b8623c')] },
  { id: 'tash', name: 'a very serious moustache', where: 'face', art: [P('M50 62c-5-5-14-4-19 3 7 1 14 2 19-1 5 3 12 2 19 1-5-7-14-8-19-3z', '#4a3026')] },
  { id: 'tart', name: 'an egg tart', where: 'head', art: [P('M33 20h34l-5 14H38z', '#cf9d62'), ['ellipse', { cx: 50, cy: 20, rx: 17, ry: 5.5, fill: '#f0cd75' }], ['ellipse', { cx: 45, cy: 19, rx: 4, ry: 1.5, fill: '#d9ab4f' }]] },
  { id: 'bow', name: 'a bow tie for no occasion', where: 'body', art: [P('M50 80 36 72v16zM50 80l14-8v16z', '#b5586a'), ['circle', { cx: 50, cy: 80, r: 4, fill: '#843c4c' }]] },
  { id: 'duck', name: 'a duck who lives there now', where: 'head', art: [P('M36 24c0 8 6 10 14 10s16-3 15-12c-4 3-8 3-11 1 2-6-1-12-7-12s-9 5-8 10z', '#f2d27a'), P('M39 17l-8 2 8 3z', '#dd9550'), ['circle', { cx: 45, cy: 16, r: 1.6, fill: '#2a2320' }]] },
  { id: 'monocle', name: 'a monocle', where: 'face', art: [['circle', { cx: 61, cy: 53, r: 9, fill: '#fff', 'fill-opacity': 0.25, stroke: '#b8935a', 'stroke-width': 2.5 }], L('M68 59c5 6 5 14 2 22', '#b8935a', 1.5)] },
  { id: 'tram', name: 'a tiny Hong Kong tram', where: 'head', art: [P('M34 6h32v26H34z', '#4f8a6d'), P('M37 9h7v7h-7zM46.500 9h7v7h-7zM56 9h7v7h-7zM37 20h7v7h-7zM46.500 20h7v7h-7zM56 20h7v7h-7z', '#fff3cf'), P('M34 17h32v2H34z', '#e3bd68')] },
  { id: 'lemon', name: 'half a lemon', where: 'head', art: [P('M30 33a20 20 0 0 1 40 0z', '#e9cb68'), P('M34 32a16 16 0 0 1 32 0z', '#fbf0bf'), L('M50 32V18M50 32 39 21M50 32l11-11', '#e9cb68', 1.6)] },
  { id: 'shades', name: 'sunglasses, worn indoors', where: 'face', art: [P('M30 47h17v6a8.500 8.500 0 0 1-17 0zM53 47h17v6a8.500 8.500 0 0 1-17 0z', '#1e1b1a'), L('M46 49h8', '#1e1b1a', 3)] },
  { id: 'brolly', name: 'an umbrella hat', where: 'head', art: [P('M22 26a28 22 0 0 1 56 0c-5-4-9-4-14 0-5-4-9-4-14 0-5-4-9-4-14 0-5-4-9-4-14 0z', '#8f7bab'), L('M50 4v28', '#3c2a52', 2)] },
  { id: 'medal', name: 'a medal for being round', where: 'body', art: [P('M42 70h16l-5 10h-6z', '#b5586a'), ['circle', { cx: 50, cy: 84, r: 7, fill: '#e3bd68', stroke: '#a98238', 'stroke-width': 1.5 }]] },
  { id: 'crown', name: 'a crown, slightly too big', where: 'head', art: [P('M28 34 25 10l13 10L50 5l12 15 13-10-3 24z', '#e3bd68'), ['circle', { cx: 50, cy: 26, r: 3, fill: '#b5586a' }]] },
];
const BERET = { id: 'beret', name: 'an artist’s beret', where: 'head', art: [P('M27 29c0-12 14-19 27-17 14 2 22 9 19 16-4 6-44 8-46 1z', '#7f4a5c'), L('M52 12l2-6', '#7f4a5c', 3)] };
const SWEAT = { id: 'sweat', name: 'a sweatband', where: 'head', art: [P('M25 40c12-9 38-9 50 0l-2 7c-12-8-34-8-46 0z', '#cf7355'), L('M27 43c13-8 33-8 46 0', '#fff', 1.5)] };

export const baoName = () => settings().bao || 'Bao';
const nodes = art => art.map(([tag, attrs]) => svg(tag, attrs));
export function drawingNodes(d) { return (d.strokes || []).map(s => svg('path', { d: s.d, fill: 'none', stroke: s.c, 'stroke-width': s.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
// Your own drawings, to put in a note.
export const ownDrawings = () => (can('bao.on') ? all('drawing').map(d => ({ ...d, face: () => sticker(d) })) : []);
export const asPicture = d => ({ strokes: true, data: JSON.stringify({ w: 100, h: 100, strokes: d.strokes || [] }) });
export const sticker = d => svg('svg', { viewBox: '0 0 100 100', class: 'sticker', role: 'img', 'aria-label': d.name || 'Drawing' }, ...drawingNodes(d));

// Everything earned is worked out from what you did, so nothing can go missing or be counted twice.
export function earned() {
  const onTime = (act('goals.steps') || []).filter(s => s.done && s.date && s.done <= s.date).length;
  const got = Array.from({ length: Math.min(onTime, TREASURES.length) }, (_, i) => TREASURES[i]);
  if (all('drawing').length) got.push(BERET);
  if ((act('training.days') || 0) >= 5) got.push(SWEAT);
  return got;
}
const outfit = () => {
  const w = settings().wear || {}, have = new Map(earned().map(t => [t.id, t]));
  return ['body', 'face', 'head'].map(k => have.get(w[k]) || (w[k] && get(w[k])) || null).filter(Boolean);
};

// What's special about today, if he's allowed to dress up for it.
export const manner = () => settings().manner || 'silly';
export const special = () => (settings().nodress ? null : occasion((act('plans.on', today()) || []).map(p => p.title), (act('plans.countdowns') || []).map(({ p, date }) => ({ title: p.title, days: daysBetween(today(), date) })), manner()));
const looks = () => ({ made: settings().dough, cheeks: settings().cheeks });

// mood: happy, party, wait, nap or love
// hold: a page's id, for something to carry. See bao-art.js for the drawing itself.
export const build = list => list.map(([tag, attrs, kids]) => svg(tag, attrs, ...(kids ? build(kids.filter(Boolean)) : [])));
export function bao(mood = 'happy', extra, label, hold, plain) {
  const day = plain ? null : special(), worn = [...outfit(), ...(day?.wear ? [day.wear] : []), ...(extra ? [extra] : [])]; if (hold && day?.hold) hold = day.hold;
  const wear = worn.map(w => ({ where: w.where, kids: w.art || [['g', { transform: 'translate(24 -12) scale(.52)' }, (w.strokes || []).map(k => L(k.d, k.c, k.w))]] }));
  return svg('svg', { viewBox: '0 -14 100 114', class: 'bao ' + mood, role: 'img', 'aria-label': label || baoName() }, ...build(baoArt({ mood, hold, worn: wear, ...looks() })));
}

export const plainBun = () => bun(BUNS.at(-1));
export const bun = (b, hidden) => svg('svg', { viewBox: '0 0 60 50', class: 'bun' + (hidden ? ' secret' : ''), 'aria-hidden': 'true' },
  svg('ellipse', { cx: 30, cy: 45, rx: 22, ry: 3, fill: '#000', opacity: 0.14 }),
  svg('path', { d: 'M30 8c13 2 24 13 24 24 0 9-10 12-24 12S6 41 6 32C6 21 17 10 30 8z', fill: hidden ? 'currentColor' : b.dough }),
  !hidden && svg('path', { d: 'M30 9c-2 5-6 8-11 10M30 9v11M30 9c2 5 6 8 11 10', fill: 'none', stroke: b.top, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
  !hidden && svg('circle', { cx: 30, cy: 9, r: 3.2, fill: b.top }));

// Someone else's picture: the same dumpling without your Bao's clothes.
export const plainBao = mood => svg('svg', { viewBox: '0 -14 100 114', class: 'bao ' + mood, 'aria-hidden': 'true' }, ...build(baoArt({ mood, worn: [] })));

// Bao saying something inside a page: an empty list, a question, a wait.
export const baoSays = (text, mood = 'happy') => (act('bao.on') ? h('div', { class: 'baosays' }, bao(mood), h('p', { class: 'bubble' }, text)) : h('p', { class: 'lead' }, text));

// ---------- celebrating ----------
export function celebrate(title, text, treasure) {
  if (settings().quiet) return toast(`${title} ${text}`);
  document.querySelector('dialog.yay')?.remove();
  const box = h('dialog', { class: 'yay', 'aria-label': title, onclose: () => box.remove(), onclick: e => { if (e.target === box) box.close(); } },
    h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 24 }, (_, i) => h('i', { class: `heat${(i % 5) + 1}`, vars: { x: `${(i * 37) % 100}%`, wait: `${(i % 8) * 0.09}s`, turn: `${i * 47}deg` } }))),
    bao('party', treasure), h('h2', {}, title), h('p', {}, text),
    h('div', { class: 'row' }, treasure && h('button', { class: 'primary', onclick: () => { wear(treasure); box.close(); } }, 'Wear it'), h('button', { onclick: () => box.close() }, treasure ? 'Save it for later' : 'Lovely')));
  document.body.append(box);
  box.showModal();
}
const wear = t => set('settings', { type: 'settings', wear: { ...(settings().wear || {}), [t.where || 'head']: t.id } });
// Called with what was earned before a change; tells you about anything new.
export function rewardSince(before, title, otherwise) {
  const had = new Set(before.map(t => t.id)), fresh = earned().find(t => !had.has(t.id));
  if (fresh) celebrate(title, `${baoName()} found ${fresh.name}.`, fresh);
  else if (otherwise) celebrate(title, otherwise);
}

// ---------- drawing ----------
const INKS = ['#2a2320', '#ffffff', '#e4572e', '#f2c14e', '#1f8a5b', '#8b5cc7', '#e58bb0', '#8a5a34'];
function studio() {
  const s = ui.sketch ||= { strokes: [], ink: INKS[2], width: 6, name: '' };
  const size = () => s.strokes.reduce((t, x) => t + x.d.length, 0);
  const board = svg('svg', { viewBox: '0 0 100 100', class: 'board-draw', role: 'img', 'aria-label': 'Drawing area' }, ...drawingNodes(s));
  const at = e => { const b = board.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 100, ((e.clientY - b.top) / b.height) * 100].map(n => Math.round(n * 10) / 10); };
  let line = null, last;
  board.addEventListener('pointerdown', e => {
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    last = at(e);
    line = { c: s.ink, w: s.width, d: `M${last[0]} ${last[1]}l.1 0` };
    board.append(...drawingNodes({ strokes: [line] }));
  });
  board.addEventListener('pointermove', e => {
    if (!line || size() + line.d.length > 60000) return;
    const p = at(e);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.8) return;
    last = p;
    line.d += `L${p[0]} ${p[1]}`;
    board.lastChild.setAttribute('d', line.d);
  });
  const end = () => { if (line) { s.strokes.push(line); line = null; requestRender(); } };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', end);
  const name = h('input', { k: 'sketchname', maxlength: 60, 'aria-label': 'Name', placeholder: 'Name it, e.g. Party octopus' });
  return h('section', { class: 'block' }, h('h3', {}, 'Draw something'), h('p', { class: 'meta' }, `${baoName()} can wear it, and you can stick it on a day in your calendar.`),
    h('div', { class: 'studio' }, board,
      h('div', { class: 'tools' },
        h('div', { class: 'inks', role: 'group', 'aria-label': 'Colour' }, INKS.map((c, i) => h('button', { 'aria-pressed': String(s.ink === c), 'aria-label': `Colour ${i + 1}`, vars: { paint: c }, onclick: () => { s.ink = c; requestRender(); } }))),
        h('div', { class: 'switch', role: 'group', 'aria-label': 'Brush' }, [[3, 'Thin'], [6, 'Medium'], [13, 'Fat']].map(([w, l]) => h('button', { 'aria-pressed': String(s.width === w), onclick: () => { s.width = w; requestRender(); } }, l))),
        h('div', { class: 'row' }, h('button', { disabled: !s.strokes.length, onclick: () => { s.strokes.pop(); requestRender(); } }, 'Undo'), h('button', { disabled: !s.strokes.length, onclick: () => { s.strokes = []; requestRender(); } }, 'Start over')),
        name,
        h('button', {
          class: 'primary', disabled: !s.strokes.length, onclick: () => {
            const before = earned();
            set(newId('drawing'), { type: 'drawing', name: name.value.trim() || 'Untitled', strokes: s.strokes, date: today() });
            ui.sketch = null; name.value = ''; name._initial = '';
            rewardSince(before, 'A masterpiece!', null);
            requestRender();
          },
        }, 'Save drawing'))));
}

// What he can do so far. Tapping one shows it, on the big Bao at the top of the page.
function trickList() {
  const n = played(get('play'), get('treats')), can1 = learned(n), next = upNext(n), before = can1.at(-1)?.at || 0;
  const show = t => { const box = document.querySelector('.meet'), stage = box.querySelector('.stage'); box.scrollIntoView({ block: 'nearest' }); document.getElementById('tricksay').textContent = t.say; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) perform(stage, t.id, plainBun); };
  return h('section', { class: 'block tricks' }, h('h3', {}, 'Tricks'),
    h('p', { class: 'meta' }, can1.length ? 'Tap one to see it. Now and then he does one by himself.' : `Throw ${baoName()}, tickle him with three quick taps, or give him a bun. He learns as you play.`),
    can1.length > 0 && h('div', { class: 'chips' }, can1.map(t => h('button', { k: 'trick' + t.id, onclick: () => show(t) }, t.name))), h('p', { id: 'tricksay', role: 'status' }),
    next ? [h('div', { class: 'trickbar', 'aria-hidden': 'true' }, h('i', { vars: { done: `${Math.round(((n - before) / (next.at - before)) * 100)}%` } })), h('p', { class: 'meta' }, `${can1.length} of ${TRICKS.length} learned. ${next.at - n < 4 ? 'The next one is very close.' : 'A bit more play and he’ll have another.'}`)] : h('p', { class: 'meta' }, 'He knows them all. He’s insufferable about it.'));
}

// His page in Settings.
export function baoPage(card, choice, toggle, save) {
  const s = settings(), dough = DOUGHS[s.dough] ? s.dough : 'plain', day = special(), name = baoName();
  const option = (key, now, id, label, art) => h('button', { k: key + id, 'aria-pressed': String(now === id), onclick: () => save({ [key]: id }) }, svg('svg', { viewBox: '0 -14 100 114', 'aria-hidden': 'true' }, ...build(baoArt(art))), h('span', {}, label));
  return [card('What he’s made of', h('div', { class: 'small-bao' }, bao(day?.mood || 'happy')), h('div', { class: 'doughs', role: 'group', 'aria-label': 'What he’s made of' }, Object.entries(DOUGHS).map(([id, [label]]) => option('dough', dough, id, label, { made: id, cheeks: s.cheeks }))), h('div', { class: 'doughs', role: 'group', 'aria-label': 'Cheeks' }, Object.entries(CHEEKS).map(([id, label]) => option('cheeks', s.cheeks || 'rosy', id, label, { made: dough, cheeks: id }))),
    choice('Size', 'palsize', [['small', 'Small'], ['normal', 'Normal'], ['big', 'Big']], 'normal'), toggle('Dresses up for the day', !s.nodress, v => save({ nodress: !v }), day?.wear ? 'He’s dressed for today.' : 'A party hat for birthdays, a straw hat for trips, glasses for exams.')),
  card('How he behaves', choice(`${name} around the app`, 'pal', [['on', 'Lively'], ['still', 'Quiet'], ['off', 'Away']], 'on', 'Quiet keeps still and only talks when tapped.'), choice('How he talks', 'manner', [['silly', 'Silly'], ['gentle', 'Gentle'], ['brief', 'Few words']], 'silly', 'Few words sticks to what’s next.'),
    toggle('Greets me once a day', !s.nogreet, v => save({ nogreet: !v })), toggle('Reacts to what I log', !s.noreact, v => save({ noreact: !v })), toggle('Celebrate when I finish something', !s.quiet, v => save({ quiet: !v }), 'Off shows a small message instead.')),
  card('His spot', h('p', { class: 'meta' }, `Pick ${name} up and set him down on top of any block. He remembers one spot for each page, and ducks while you scroll. Put him back on the bar at the bottom, or:`), h('button', { onclick: () => document.dispatchEvent(new CustomEvent('bao-home')) }, 'Call him back everywhere'))];
}

register({
  id: 'bao', name: 'Bao', label: baoName, about: 'Talk to your dumpling, do the weekly check-in, and dress him up.',
  actions: { 'bao.on': () => true },
  view() {
    const have = earned(), worn = settings().wear || {}, drawings = all('drawing').sort((a, b) => b.date.localeCompare(a.date));
    const next = TREASURES[have.filter(t => TREASURES.includes(t)).length];
    const toggle = t => { const k = t.where || 'head'; set('settings', { type: 'settings', wear: { ...worn, [k]: worn[k] === t.id ? '' : t.id } }); };
    const card = (t, picture) => h('button', { class: 'treasure', 'aria-pressed': String(worn[t.where || 'head'] === t.id), onclick: () => toggle(t) }, picture, h('span', {}, t.name));
    const list = [can('chat.view') && ['talk', 'Talk'], can('room.view') && ['room', 'Room'], ['wear', 'Wardrobe'], can('memory.view') && ['memory', 'About you']].filter(Boolean), tab = list.some(([v]) => v === ui.baotab) ? ui.baotab : list[0][0], talk = tab === 'talk', tabs = list.length > 1 && h('div', { class: 'switch', role: 'group', 'aria-label': 'Show' }, list.map(([v, l]) => h('button', { 'aria-pressed': String(tab === v), onclick: () => { ui.baotab = v; requestRender(); } }, l)));
    if (talk) return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs), act('chat.view'));
    if (tab === 'room') return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs), act('room.view'));
    if (tab === 'memory') return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs), act('memory.view'));
    return h('div', { class: 'page' }, tabs && h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs),
      h('div', { class: 'meet' }, h('div', { class: 'stage' }, bao('happy', null, null, '', true)), h('div', {}, !tabs && h('h2', {}, baoName()),
        h('p', {}, have.length ? `Owns ${have.length} silly ${have.length === 1 ? 'thing' : 'things'}. Tap one to put it on or take it off.` : 'Owns nothing yet, and is fine about it.'),
        h('p', { class: 'meta' }, next ? 'Finish a goal step by its date and something new turns up.' : 'You’ve found every treasure. Draw some more!'))),
      trickList(),
      (have.length > 0 || drawings.length > 0) && h('section', { class: 'block' }, h('h3', {}, 'Wardrobe'), h('div', { class: 'wardrobe' },
        have.map(t => card(t, svg('svg', { viewBox: { head: '15 -2 70 44', face: '22 38 56 34', body: '28 64 44 32' }[t.where], 'aria-hidden': 'true' }, ...nodes(t.art)))),
        drawings.map(d => card(d, sticker(d))))),
      h('div', { class: 'row' }, h('button', { k: 'baolooks', onclick: () => { ui.view = 'settings'; ui.setpage = 'bao'; requestRender(); scrollTo(0, 0); } }, `Change how ${baoName()} looks and behaves`)),
      studio(),
      drawings.length > 0 && h('details', { open: ui.open.drawings, ontoggle: e => { ui.open.drawings = e.target.open; } }, h('summary', {}, 'Manage drawings'),
        h('ul', { class: 'list' }, drawings.map(d => h('li', {}, sticker(d), h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, d.name), h('span', { class: 'meta' }, fmt(d.date, { day: 'numeric', month: 'long', year: 'numeric' })))), h('button', { class: 'quiet', 'aria-label': `Delete ${d.name}`, onclick: () => remove([d.id], `${d.name} deleted`) }, '×'))))));
  },
});
