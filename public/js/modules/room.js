// Bao's room: fills up with what you do around the app. Drag things where you like them.
import { register, all, get, set, h, svg, ui, today, on, act, can, watch, requestRender } from '../core.js';
import { P, L } from '../bao-art.js';
import { bao, baoName, build, drawingNodes } from './bao.js';
import { ratingOf } from './rating.js';
import { pointsOn } from './training.js';

const R = (x, y, width, height, fill, rx = 2, more) => ['rect', { x, y, width, height, rx, fill, ...more }], C = (cx, cy, r, fill, more) => ['circle', { cx, cy, r, fill, ...more }], O = (cx, cy, rx, ry, fill, more) => ['ellipse', { cx, cy, rx, ry, fill, ...more }];
const WOOD = '#a9795a', DARK = '#7d5640', BOOKS = ['#8a6674', '#b98479', '#7fa38d', '#d9ab85', '#6f6683', '#93a077', '#c9a25f', '#54485a'];

// What you've done, counted from your records, so nothing here can be lost or counted twice.
const COUNT = {
  rated: () => all('day').filter(d => d.rating).length, good: () => all('day').filter(d => d.rating >= 4).length, notes: () => all('day').filter(d => d.note).length, plans: () => all('done').filter(d => d.on).length,
  steps: () => (act('goals.steps') || []).filter(s => s.done).length, study: () => all('study').length, meals: () => all('meal').filter(m => m.made).length, workouts: () => all('workout').length, drawings: () => all('drawing').length, checkins: () => all('checkin').filter(c => c.finished).length,
};
// Drawn from the middle of the foot (0,0); things on the wall from their middle. n is how much you've done, for things that grow.
export const THINGS = [
  { id: 'rug', name: 'a round rug', count: 'rated', need: 0, x: 178, y: 268, flat: true, art: () => [O(0, 0, 92, 22, '#c9a08f'), O(0, 0, 76, 17, '#e3c4b0'), O(0, 0, 52, 11, '#c9a08f'), O(0, 0, 30, 6, '#e3c4b0')] },
  { id: 'window', name: 'a window', count: 'rated', need: 0, x: 92, y: 84, wall: true, art: () => view(false) },
  { id: 'lamp', name: 'a paper lamp', count: 'rated', need: 3, how: 'Rate 3 days', x: 318, y: 240, art: () => [O(0, 0, 17, 4, DARK), L('M0 0V-84', DARK, 4), P('M-24-84h48l-9-36h-30z', '#f3ddb0', { stroke: '#c9a25f', 'stroke-width': 2, 'stroke-linejoin': 'round' }), L('M-20-96h40M-17-108h34', '#dcbf85', 1.5)] },
  { id: 'plant', name: 'a plant that grows', count: 'plans', need: 5, how: 'Tick 5 plans', x: 38, y: 244, art: n => plant(n) },
  { id: 'poster', name: 'a tram poster', count: 'steps', need: 3, how: 'Finish 3 goal steps', x: 178, y: 62, wall: true, art: () => [R(-27, -36, 54, 72, '#f5ead6', 2, { stroke: '#d8c4a4', 'stroke-width': 1.5 }), R(-17, -22, 34, 40, '#5f8f77', 4), R(-17, -3, 34, 4, '#e3bd68'), ...[-13, -3, 7].flatMap(x => [R(x, -17, 7, 10, '#f8f0d8', 1), R(x, 5, 7, 8, '#f8f0d8', 1)]), C(-9, 20, 3, '#4c4441'), C(9, 20, 3, '#4c4441'), L('M-14 29h28', '#a9795a', 2)] },
  { id: 'shelf', name: 'a bookshelf', count: 'study', need: 3, how: 'Finish 3 study sessions', x: 250, y: 62, wall: true, art: n => [R(-36, 12, 72, 6, WOOD), L('M-26 18v7M26 18v7', DARK, 3), ...BOOKS.slice(0, Math.min(8, n)).map((c, i) => R(-33 + i * 8.3, 12 - [25, 21, 28, 23, 26, 20, 27, 24][i], 7, [25, 21, 28, 23, 26, 20, 27, 24][i], c, 1))] },
  { id: 'frame', name: 'your latest drawing, framed', count: 'drawings', need: 1, how: 'Draw something', x: 318, y: 74, wall: true, art: () => [R(-25, -25, 50, 50, '#f6f1e7', 2, { stroke: WOOD, 'stroke-width': 5 })], more: () => { const d = all('drawing').sort((a, b) => b.date.localeCompare(a.date))[0]; return d ? [svg('g', { transform: 'translate(-20 -20) scale(.4)' }, ...drawingNodes(d))] : []; } },
  { id: 'teapot', name: 'a little tea table', count: 'checkins', need: 1, how: 'Do one weekly check-in', x: 84, y: 282, art: () => [O(0, -24, 34, 8, WOOD), P('M-34-24v4a34 8 0 0 0 68 0v-4a34 8 0 0 1-68 0z', DARK), L('M-20-15l-4 15M20-15l4 15', DARK, 4), O(-6, -36, 13, 10, '#8fae9a'), L('M6-38q8-1 9-8M-18-40q-9 3 0 9', '#6f917d', 3.5), O(-6, -46, 7, 2, '#6f917d'), C(-6, -48.5, 2.2, '#6f917d'), P('M14-34h12l-2 8h-8z', '#f5ead6')] },
  { id: 'weights', name: 'tiny weights', count: 'workouts', need: 5, how: 'Log 5 workouts', x: 262, y: 288, art: () => [L('M-18-8h36', '#9a918b', 4), ...[-22, -15, 9, 16].map((x, i) => R(x, i % 3 ? -17 : -14, 6, i % 3 ? 17 : 12, '#665d58', 2))] },
  { id: 'radio', name: 'a small radio', count: 'notes', need: 10, how: 'Write 10 notes', x: 300, y: 262, art: () => [L('M12-26l10-20', '#8b837d', 2), R(-22, -27, 44, 27, '#b5646a', 5), C(-9, -13, 8.5, '#f5ead6'), C(-9, -13, 4, '#d8b9a8'), R(4, -21, 13, 6, '#f5ead6'), C(7, -8, 2.3, '#f5ead6'), C(14, -8, 2.3, '#f5ead6')] },
  { id: 'steamer', name: 'a bamboo steamer', count: 'meals', need: 10, how: 'Eat 10 planned meals', x: 134, y: 290, art: () => [P('M-24-17h48v13q0 4-4 4h-40q-4 0-4-4z', '#cfa673'), L('M-24-8h48', '#a77f4e', 2), O(0, -17, 24, 6, '#e6c797'), O(-8, -20, 8, 6, '#fdf1dc', { stroke: '#c39a6e' }), O(8, -20, 8, 6, '#fdf1dc', { stroke: '#c39a6e' }), L('M-4-31c-3-4 3-6 0-10M6-31c-3-4 3-6 0-10', '#b8aea7', 1.6)] },
  { id: 'lights', name: 'fairy lights', count: 'good', need: 10, how: 'Have 10 good days', x: 180, y: 14, wall: true, art: () => [L('M-176-6Q-132 20-88-4T0-4 88-4 176-6', '#7d6a5e', 1.5), ...[-154, -132, -110, -66, -44, -22, 22, 44, 66, 110, 132, 154].map((x, i) => C(x, [6, 9, 5][i % 3], 4.2, ['#eccf98', '#d9a08f', '#a9c3a4', '#c0b2d3'][i % 4], { class: 'twinkle', style: `animation-delay:${(i % 4) * 0.5}s` }))] },
  { id: 'fish', name: 'a goldfish called Soup', count: 'rated', need: 25, how: 'Rate 25 days', x: 216, y: 236, art: () => [R(-16, -14, 32, 14, WOOD), C(0, -32, 19, '#cfe0d8', { 'fill-opacity': 0.75, stroke: '#9fb8ac', 'stroke-width': 1.5 }), ['g', { class: 'swim' }, [O(0, -31, 7, 4.5, '#df8a57'), P('M6-31l7-5v10z', '#df8a57'), C(-4, -32, 1, '#3a2822')]], O(0, -50, 11, 2.5, '#e6f0ea')] },
  { id: 'sofa', name: 'a very soft sofa', count: 'plans', need: 40, how: 'Tick 40 plans', x: 176, y: 232, art: () => [R(-58, -48, 116, 42, '#8f9f86', 12), R(-50, -25, 49, 20, '#a5b59b', 6), R(1, -25, 49, 20, '#a5b59b', 6), R(-68, -33, 18, 32, '#7f8f76', 8), R(50, -33, 18, 32, '#7f8f76', 8), L('M-54-1v4M54-1v4', DARK, 4)] },
];
function plant(n) {
  const leaf = (x, y, a, s, c) => P('M0 0C-9-8-8-22 0-30 8-22 9-8 0 0z', c, { transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }), big = n >= 75 ? 1.9 : n >= 25 ? 1.45 : 1;
  return [...(n >= 25 ? [leaf(0, -28, -58, big * 0.9, '#7c9a77'), leaf(0, -28, 58, big * 0.9, '#7c9a77')] : []), leaf(0, -28, -30, big, '#8fae86'), leaf(0, -28, 30, big, '#8fae86'), leaf(0, -28, 0, big * 1.1, '#6d8c69'), ...(n >= 75 ? [C(-16, -72, 5, '#e3a9a0'), C(15, -66, 5, '#e3a9a0'), C(1, -84, 5, '#e3a9a0')] : []), P('M-15-28h30l-4 28h-22z', '#c4806a'), R(-17, -31, 34, 7, '#b06f5a', 3)];
}
// The sky follows your clock. Six goal steps in, the view changes.
function view() {
  const hour = new Date().getHours(), night = hour >= 19 || hour < 6, dusk = !night && (hour >= 17 || hour < 8), sky = night ? '#453f5c' : dusk ? '#e9b99a' : '#d5e2d6', far = COUNT.steps() >= 6, tower = night ? '#5f5878' : dusk ? '#b98479' : '#9db5a4';
  return [R(-44, -38, 88, 76, sky), night ? C(24, -20, 8, '#f1e4bd') : C(24, dusk ? 2 : -18, 9, dusk ? '#f6dca6' : '#f4e7bd'), ...(night ? [[-30, -26], [-10, -14], [4, -30], [-22, -4]].map(([x, y]) => C(x, y, 1.1, '#f4ead0')) : [O(-18, -18, 13, 4, '#fff', { opacity: 0.7 })]),
    ...(far ? [...[[-44, 14, 24], [-31, 9, 38], [-20, 12, 28], [-6, 8, 52], [4, 13, 31], [19, 9, 44], [30, 14, 26]].map(([x, w, t]) => R(x, 38 - t, w, t, tower, 1)), P('M-6-14l4-11 4 11z', tower), ...(night ? [[-28, 8], [-28, 18], [-3, -4], [-3, 10], [8, 16], [22, 4], [22, 16], [34, 22]].map(([x, y]) => R(x, y, 3, 3, '#f1d99a', 0.5)) : [])] : [P('M-44 38v-16q22-14 44-3t44-5v24z', night ? '#5b6a62' : '#a9c3a4')]),
    R(-47, -41, 94, 82, 'none', 4, { stroke: '#f5ead6', 'stroke-width': 7 }), L('M0-38v76M-44 0h88', '#f5ead6', 4), R(-54, 39, 108, 7, '#e8d9be', 3)];
}
export const owned = () => THINGS.filter(t => COUNT[t.count]() >= t.need);
const spot = t => get('room:' + t.id) || {};
const LINE = () => {
  const hour = new Date().getHours(), have = new Set(owned().filter(t => !spot(t).away).map(t => t.id)), name = baoName(), list = [`${name} is standing in the middle, admiring it all.`];
  if (have.has('teapot')) list.push(`${name} has put the kettle on. There’s a cup for you.`);
  if (have.has('plant')) list.push(`${name} told the plant about your week. It’s taller now.`);
  if (have.has('fish')) list.push(`${name} and Soup are having a staring contest. Soup is winning.`);
  if (have.has('radio')) list.push(`${name} is humming along. It’s only static.`);
  if (have.has('sofa')) list.push(`${name} can’t get up onto the sofa, but likes knowing it’s there.`);
  if (have.has('frame')) list.push(`${name} shows your drawing to everyone who visits. Nobody visits. Still.`);
  return hour >= 22 || hour < 6 ? `${name} is asleep. Shh.` : list[(Number(today().slice(8)) + hour) % list.length];
};

function scene() {
  const hour = new Date().getHours(), asleep = hour >= 22 || hour < 6, dark = hour >= 19 || hour < 6, have = owned().filter(t => !spot(t).away), at = t => [spot(t).x ?? t.x, spot(t).y ?? t.y];
  const box = svg('svg', { viewBox: '0 0 360 300', class: 'room', role: 'group', 'aria-label': `${baoName()}’s room` });
  const place = (t, x, y) => { const wide = t.id === 'lights'; return [wide ? 180 : Math.min(336, Math.max(24, Math.round(x))), Math.round(t.wall ? Math.min(wide ? 40 : 160, Math.max(wide ? 8 : 42, y)) : Math.min(294, Math.max(218, y)))]; };
  const item = t => {
    const g = svg('g', { class: 'thing', tabindex: 0, role: 'button', 'aria-label': `${t.name}. Use the arrow keys to move it`, 'data-k': 'thing' + t.id, transform: `translate(${at(t)})` }, ...build(t.art(COUNT[t.count]())), ...(t.more?.() || []));
    let from = null, now = at(t);
    const point = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(box.getScreenCTM().inverse()), put = xy => { now = place(t, ...xy); g.setAttribute('transform', `translate(${now})`); }, keep = () => set('room:' + t.id, { type: 'room', x: now[0], y: now[1], away: false });
    g.addEventListener('pointerdown', e => { const p = point(e); from = [p.x - now[0], p.y - now[1]]; g.setPointerCapture(e.pointerId); g.classList.add('held'); });
    g.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // or the browser takes the drag for a scroll
    g.addEventListener('pointermove', e => { if (from) { const p = point(e); put([p.x - from[0], p.y - from[1]]); } });
    const drop = () => { if (!from) return; from = null; g.classList.remove('held'); if (now.join() !== at(t).join()) keep(); };
    g.addEventListener('pointerup', drop); g.addEventListener('pointercancel', drop);
    g.addEventListener('keydown', e => { const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (!d) return; e.preventDefault(); put([now[0] + d[0], now[1] + d[1]]); keep(); });
    return g;
  };
  const him = bao(asleep ? 'nap' : 'happy', null, baoName()); for (const [k, v] of Object.entries({ x: 133, y: 166, width: 92, height: 105 })) him.setAttribute(k, v);
  // In the evening the room dims around him, and the lamp comes on.
  const night = () => { const lamp = have.find(t => t.id === 'lamp'), [x, y] = lamp ? at(lamp) : []; return [svg('rect', { width: 360, height: 300, class: 'roomdark' }), ...(lamp ? [72, 46, 24].map(r => svg('circle', { cx: x, cy: y - 100, r, class: 'glow' })) : [])]; };
  // Back to front: the wall, what lies flat, then whatever stands furthest away. Bao stands at y = 266.
  const floor = have.filter(t => !t.wall && !t.flat).sort((a, b) => at(a)[1] - at(b)[1]);
  box.append(svg('rect', { width: 360, height: 300, class: 'roomwall' }), svg('rect', { y: 204, width: 360, height: 96, class: 'roomfloor' }), svg('rect', { y: 200, width: 360, height: 7, class: 'roomedge' }),
    ...have.filter(t => t.wall).map(item), ...have.filter(t => t.flat).map(item), ...floor.filter(t => at(t)[1] < 266).map(item), ...(dark ? night() : []), him, ...floor.filter(t => at(t)[1] >= 266).map(item));
  return box;
}
function roomView() {
  const have = owned(), ids = new Set(have.map(t => t.id)), more = THINGS.filter(t => !ids.has(t.id) && known(t)).sort((a, b) => COUNT[b.count]() / b.need - COUNT[a.count]() / a.need), next = ui.open.roomall ? more : more.slice(0, 3);
  return h('div', { class: 'roompage' }, scene(), h('p', { class: 'roomline' }, LINE()), h('p', { class: 'meta' }, 'Drag things to move them.'),
    h('details', { class: 'block', open: !!ui.open.roomthings, ontoggle: e => { ui.open.roomthings = e.target.open; } }, h('summary', {}, 'Choose what’s out'), h('div', { class: 'chips' }, have.map(t => h('button', { 'aria-pressed': String(!spot(t).away), onclick: () => set('room:' + t.id, { type: 'room', away: !spot(t).away }) }, short(t))), have.some(t => spot(t).x !== undefined) && h('button', { class: 'quiet', onclick: () => have.filter(t => spot(t).x !== undefined).forEach(t => set('room:' + t.id, { type: 'room', x: t.x, y: t.y })) }, 'Put everything back'))),
    next.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Coming next'), h('ul', { class: 'list' }, next.map(t => { const n = COUNT[t.count](); return h('li', { class: 'nextthing' }, h('span', {}, h('span', { class: 'title' }, short(t)), h('span', { class: 'meta' }, `${t.how}. ${n} of ${t.need} so far`)), h('div', { class: 'track' }, h('div', { class: 'fill plain', vars: { pct: `${(n / t.need) * 100}%` } }))); })), more.length > 3 && h('button', { class: 'quiet', onclick: () => { ui.open.roomall = !ui.open.roomall; requestRender(); } }, ui.open.roomall ? 'Show fewer' : `${more.length - 3} more to find`)));
}
const short = t => t.name.replace(/^(a|an|the) /, '').replace(/^./, c => c.toUpperCase());
// Things that need a part you've switched off aren't dangled in front of you.
const known = t => ({ steps: 'goals.steps', study: 'study.on', meals: 'meals.on', workouts: 'training.days', checkins: 'chat.view', plans: 'plans.add' }[t.count] ? can({ steps: 'goals.steps', study: 'study.on', meals: 'meals.on', workouts: 'training.days', checkins: 'chat.view', plans: 'plans.add' }[t.count]) : true);

// Bao mentions it when something new turns up. What he has already told you is remembered on this device.
const TOLD = 'daybook-room';
watch(() => setTimeout(() => {
  if (!can('room.view')) return;
  const ids = owned().map(t => t.id);
  let told = null;
  try { told = JSON.parse(localStorage.getItem(TOLD)); localStorage.setItem(TOLD, JSON.stringify(ids)); } catch { return; }
  const fresh = told && owned().find(t => !told.includes(t.id));
  if (fresh) document.dispatchEvent(new CustomEvent('bao-says', { detail: `Something new for my room: ${fresh.name}!` }));
}, 1500));

register({ id: 'room', name: 'Bao’s room', label: () => `${baoName()}’s room`, about: 'A little room that fills up as you use the app.', needs: 'bao', actions: { 'room.view': roomView } });
