// Bao: a dumpling who walks your goals with you. Steps done on time earn something silly to wear.
import { register, all, get, set, newId, remove, h, svg, ui, settings, today, fmt, act, can, toast, requestRender } from '../core.js';

const P = (d, fill, more) => ['path', { d, fill, ...more }];
const L = (d, stroke = '#2a2320', w = 2.5) => ['path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
// Drawn in a 100 x 100 box; the head's top is near y = 30. where: head, face or body.
const TREASURES = [
  { id: 'cone', name: 'a traffic cone', where: 'head', art: [P('M50 2 62 31H38z', '#f0743e'), P('M45 15h10l2.500 6h-15z', '#fff'), P('M31 29h38v5H31z', '#d95b27')] },
  { id: 'tash', name: 'a very serious moustache', where: 'face', art: [P('M50 62c-5-5-14-4-19 3 7 1 14 2 19-1 5 3 12 2 19 1-5-7-14-8-19-3z', '#4a3026')] },
  { id: 'tart', name: 'an egg tart', where: 'head', art: [P('M33 20h34l-5 14H38z', '#d99a4a'), ['ellipse', { cx: 50, cy: 20, rx: 17, ry: 5.5, fill: '#ffd24d' }], ['ellipse', { cx: 45, cy: 19, rx: 4, ry: 1.5, fill: '#e8a92e' }]] },
  { id: 'bow', name: 'a bow tie for no occasion', where: 'body', art: [P('M50 80 36 72v16zM50 80l14-8v16z', '#c23b5a'), ['circle', { cx: 50, cy: 80, r: 4, fill: '#8f2440' }]] },
  { id: 'duck', name: 'a duck who lives there now', where: 'head', art: [P('M36 24c0 8 6 10 14 10s16-3 15-12c-4 3-8 3-11 1 2-6-1-12-7-12s-9 5-8 10z', '#ffd84a'), P('M39 17l-8 2 8 3z', '#f08a24'), ['circle', { cx: 45, cy: 16, r: 1.6, fill: '#2a2320' }]] },
  { id: 'monocle', name: 'a monocle', where: 'face', art: [['circle', { cx: 61, cy: 53, r: 9, fill: '#fff', 'fill-opacity': 0.25, stroke: '#c9973a', 'stroke-width': 2.5 }], L('M68 59c5 6 5 14 2 22', '#c9973a', 1.5)] },
  { id: 'tram', name: 'a tiny Hong Kong tram', where: 'head', art: [P('M34 6h32v26H34z', '#1f8a5b'), P('M37 9h7v7h-7zM46.500 9h7v7h-7zM56 9h7v7h-7zM37 20h7v7h-7zM46.500 20h7v7h-7zM56 20h7v7h-7z', '#fff3cf'), P('M34 17h32v2H34z', '#f2c14e')] },
  { id: 'lemon', name: 'half a lemon', where: 'head', art: [P('M30 33a20 20 0 0 1 40 0z', '#f6cf3a'), P('M34 32a16 16 0 0 1 32 0z', '#fff2a8'), L('M50 32V18M50 32 39 21M50 32l11-11', '#f6cf3a', 1.6)] },
  { id: 'shades', name: 'sunglasses, worn indoors', where: 'face', art: [P('M30 47h17v6a8.500 8.500 0 0 1-17 0zM53 47h17v6a8.500 8.500 0 0 1-17 0z', '#1e1b1a'), L('M46 49h8', '#1e1b1a', 3)] },
  { id: 'brolly', name: 'an umbrella hat', where: 'head', art: [P('M22 26a28 22 0 0 1 56 0c-5-4-9-4-14 0-5-4-9-4-14 0-5-4-9-4-14 0-5-4-9-4-14 0z', '#8b5cc7'), L('M50 4v28', '#3c2a52', 2)] },
  { id: 'medal', name: 'a medal for being round', where: 'body', art: [P('M42 70h16l-5 10h-6z', '#c23b5a'), ['circle', { cx: 50, cy: 84, r: 7, fill: '#f2c14e', stroke: '#b98718', 'stroke-width': 1.5 }]] },
  { id: 'crown', name: 'a crown, slightly too big', where: 'head', art: [P('M28 34 25 10l13 10L50 5l12 15 13-10-3 24z', '#f2c14e'), ['circle', { cx: 50, cy: 26, r: 3, fill: '#c23b5a' }]] },
];
const BERET = { id: 'beret', name: 'an artist’s beret', where: 'head', art: [P('M27 29c0-12 14-19 27-17 14 2 22 9 19 16-4 6-44 8-46 1z', '#7a2f4f'), L('M52 12l2-6', '#7a2f4f', 3)] };
const SWEAT = { id: 'sweat', name: 'a sweatband', where: 'head', art: [P('M25 40c12-9 38-9 50 0l-2 7c-12-8-34-8-46 0z', '#e4572e'), L('M27 43c13-8 33-8 46 0', '#fff', 1.5)] };

export const baoName = () => settings().bao || 'Bao';
const nodes = art => art.map(([tag, attrs]) => svg(tag, attrs));
export function drawingNodes(d) { return (d.strokes || []).map(s => svg('path', { d: s.d, fill: 'none', stroke: s.c, 'stroke-width': s.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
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

// mood: happy, party, wait or nap
// hold: something to carry, by page.
const HOLD = {
  goals: [P('M80 66h20v17H80z', '#a9683b'), L('M86 66v-4h8v4', '#6e4122', 2), P('M80 73h20v2H80z', '#6e4122')],
  insights: [['circle', { cx: 88, cy: 58, r: 9, fill: '#fff', 'fill-opacity': 0.35, stroke: '#8a5a34', 'stroke-width': 3 }], L('M82 66l-7 9', '#8a5a34', 4)],
  training: [L('M80 70h20', '#6b6461', 3), P('M78 62h5v16h-5zM97 62h5v16h-5z', '#4a4543')],
  shopping: [P('M76 66h24c0 9-5 14-12 14s-12-5-12-14z', '#c9486b'), L('M84 62c-2-3 2-5 0-8M92 62c-2-3 2-5 0-8', '#b8aea7', 1.8)],
  meals: [L('M86 48v32', '#b8aea7', 3), ['ellipse', { cx: 86, cy: 46, rx: 5, ry: 7, fill: '#b8aea7' }]],
  study: [P('M76 64c6-3 9-1 12 1v16c-3-2-6-4-12-1zM100 64c-6-3-9-1-12 1v16c3-2 6-4 12-1z', '#fff6e0', { stroke: '#a9683b', 'stroke-width': 1.5 })],
  calendar: [P('M80 78l14-22 6 4-14 22-7 3z', '#f2b134'), P('M79 85l1-7 6 4z', '#f6e3c4')],
};
export function bao(mood = 'happy', extra, label, hold) {
  const eyes = { nap: [L('M35 54c2 3 6 3 8 0M57 54c2 3 6 3 8 0')], party: [L('M35 54c2-4 6-4 8 0M57 54c2-4 6-4 8 0')] }[mood] || [['circle', { cx: 39, cy: 53, r: 3.2, fill: '#2a2320' }], ['circle', { cx: 61, cy: 53, r: 3.2, fill: '#2a2320' }]];
  const mouth = { nap: L('M47 63h6'), party: P('M43 60c2 8 12 8 14 0z', '#8f2440'), wait: L('M46 64c2-2 6-2 8 0') }[mood] || L('M44 61c3 4 9 4 12 0');
  const worn = [...outfit(), ...(extra ? [extra] : [])];
  const draw = w => (w.art ? nodes(w.art) : [svg('g', { transform: 'translate(24 -12) scale(.52)' }, ...drawingNodes(w))]);
  const at = k => worn.filter(w => (w.where || 'head') === k).slice(-1).flatMap(draw);
  return svg('svg', { viewBox: '0 -14 100 114', class: 'bao ' + mood, role: 'img', 'aria-label': label || baoName() },
    svg('ellipse', { cx: 50, cy: 95, rx: 30, ry: 4, fill: '#000', opacity: 0.16 }),
    svg('g', { class: 'legs' }, ...nodes([L('M38 88v7', '#d9c3a5', 5), L('M62 88v7', '#d9c3a5', 5)])),
    svg('g', { class: 'body' },
      ...nodes([P('M50 27c4 0 6 4 10 5 18 5 28 20 28 36 0 17-17 24-38 24s-38-7-38-24c0-16 10-31 28-36 4-1 6-5 10-5z', '#fbf1de'), L('M50 29c-1 5-4 9-9 12M50 29c0 6 0 9 0 13M50 29c1 5 4 9 9 12', '#dfc9a8', 2), ['circle', { cx: 30, cy: 62, r: 5, fill: '#f3a8a0', opacity: 0.7 }], ['circle', { cx: 70, cy: 62, r: 5, fill: '#f3a8a0', opacity: 0.7 }]]), svg('g', { class: 'eyes' }, ...nodes(eyes)), svg('g', { class: 'mouth' }, ...nodes([mouth])),
      HOLD[hold] && svg('g', { class: 'hold' }, ...nodes([...HOLD[hold], ['circle', { cx: 79, cy: 73, r: 4.5, fill: '#f3e2c4' }]])),
      ...at('body'), ...at('face'), ...at('head')),
    mood === 'nap' && svg('text', { x: 78, y: 26, 'font-size': 14, fill: 'currentColor' }, 'z z'));
}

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

register({
  id: 'bao', name: 'Bao', label: baoName, about: 'Talk to your dumpling, do the weekly check-in, and dress him up.',
  actions: { 'bao.on': () => true },
  view() {
    const have = earned(), worn = settings().wear || {}, drawings = all('drawing').sort((a, b) => b.date.localeCompare(a.date));
    const next = TREASURES[have.filter(t => TREASURES.includes(t)).length];
    const toggle = t => { const k = t.where || 'head'; set('settings', { type: 'settings', wear: { ...worn, [k]: worn[k] === t.id ? '' : t.id } }); };
    const card = (t, picture) => h('button', { class: 'treasure', 'aria-pressed': String(worn[t.where || 'head'] === t.id), onclick: () => toggle(t) }, picture, h('span', {}, t.name));
    const talk = can('chat.view') && (ui.baotab || 'talk') === 'talk', tabs = can('chat.view') && h('div', { class: 'switch', role: 'group', 'aria-label': 'Show' }, [['talk', 'Talk'], ['wear', 'Wardrobe']].map(([v, l]) => h('button', { 'aria-pressed': String((talk ? 'talk' : 'wear') === v), onclick: () => { ui.baotab = v; requestRender(); } }, l)));
    if (talk) return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs), act('chat.view'));
    return h('div', { class: 'page' }, tabs && h('div', { class: 'bar' }, h('h2', {}, baoName()), tabs),
      h('div', { class: 'meet' }, bao('happy'), h('div', {}, !tabs && h('h2', {}, baoName()),
        h('p', {}, have.length ? `Owns ${have.length} silly ${have.length === 1 ? 'thing' : 'things'}. Tap one to put it on or take it off.` : 'Owns nothing yet, and is fine about it.'),
        h('p', { class: 'meta' }, next ? 'Finish a goal step by its date and something new turns up.' : 'You’ve found every treasure. Draw some more!'))),
      (have.length > 0 || drawings.length > 0) && h('section', { class: 'block' }, h('h3', {}, 'Wardrobe'), h('div', { class: 'wardrobe' },
        have.map(t => card(t, svg('svg', { viewBox: { head: '15 -2 70 44', face: '22 38 56 34', body: '28 64 44 32' }[t.where], 'aria-hidden': 'true' }, ...nodes(t.art)))),
        drawings.map(d => card(d, sticker(d))))),
      studio(),
      drawings.length > 0 && h('details', { open: ui.open.drawings, ontoggle: e => { ui.open.drawings = e.target.open; } }, h('summary', {}, 'Manage drawings'),
        h('ul', { class: 'list' }, drawings.map(d => h('li', {}, sticker(d), h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, d.name), h('span', { class: 'meta' }, fmt(d.date, { day: 'numeric', month: 'long', year: 'numeric' })))), h('button', { class: 'quiet', 'aria-label': `Delete ${d.name}`, onclick: () => remove([d.id], `${d.name} deleted`) }, '×'))))));
  },
});
