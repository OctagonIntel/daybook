// Pictures and drawings for notes. Photos are made small on this device before they're saved, which also drops the place and time
// hidden inside them. A drawing is a list of strokes, so it can be drawn on again later.
import { h, svg, toast } from './core.js';
import { readDrawing, wash, thin } from './drawing.js';

const ROOM = 88000; // letters that fit in one saved thing, with some to spare
const SIDES = [1400, 1100, 850, 640, 480], HOW = [0.82, 0.66, 0.5];
// The best size that fits. Gives back { data, w, h }.
export async function shrink(file) {
  const from = await createImageBitmap(file), c = document.createElement('canvas'), pen = c.getContext('2d');
  try {
    for (const side of SIDES) {
      const k = Math.min(1, side / Math.max(from.width, from.height)); c.width = Math.max(1, Math.round(from.width * k)); c.height = Math.max(1, Math.round(from.height * k));
      for (const q of HOW) {
        pen.clearRect(0, 0, c.width, c.height); pen.drawImage(from, 0, 0, c.width, c.height);
        let data = c.toDataURL('image/webp', q);
        // Some browsers can't make webp. A jpeg has no see-through parts, so those become white.
        if (!data.startsWith('data:image/webp')) { pen.globalCompositeOperation = 'destination-over'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, c.width, c.height); pen.globalCompositeOperation = 'source-over'; data = c.toDataURL('image/jpeg', q); }
        if (data.length <= ROOM) return { data, w: c.width, h: c.height };
      }
    }
  } finally { from.close(); }
  throw new Error('too big');
}
const SAFE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const strokes = list => list.map(s => svg('path', { d: s.d, fill: 'none', stroke: s.c, 'stroke-width': s.w, 'stroke-opacity': s.o || 1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
// What a saved picture looks like. While it is still on its way from another device there is a quiet placeholder.
export function picEl(p, name) {
  if (p?.strokes) { const d = readDrawing(p.data); if (d) return svg('svg', { viewBox: `0 0 ${d.w} ${d.h}`, class: 'pict drawn', role: 'img', 'aria-label': name || 'Drawing' }, ...strokes(d.strokes)); }
  else if (SAFE.test(p?.data || '')) return h('img', { class: 'pict', src: p.data, alt: name || 'Picture', width: p.w, height: p.h, draggable: 'false' });
  return h('span', { class: 'pict missing' }, p ? 'This picture can’t be shown' : 'Picture on its way…');
}

const COLOURS = [['#2a2320', 'Ink'], ['#a5432c', 'Persimmon'], ['#e4572e', 'Chilli'], ['#f2b134', 'Mango'], ['#5d8a3a', 'Matcha'], ['#1f7a6b', 'Jade'], ['#8b5cc7', 'Taro'], ['#e58bb0', 'Lychee'], ['#8a5a34', 'Tea'], ['#9a938c', 'Stone'], ['#ffffff', 'White']];
const WIDTHS = [[2, 'Fine'], [5, 'Pen'], [10, 'Brush'], [22, 'Fat']], W = 400, H = 300;
let kit = { c: COLOURS[0][0], w: 5, tool: 'pen' }; // remembered between drawings
// A sheet over the whole screen to draw on. Gives back the drawing as text, or null when it was thrown away or is empty.
export function drawSheet(text) {
  const start = readDrawing(text), box = { w: start?.w || W, h: start?.h || H };
  let list = start ? start.strokes : [], gone = [], keep = true, line = null, pts = [], changed = false;
  const k = box.w / W; // older drawings are smaller, so pens are too
  const board = svg('svg', { viewBox: `0 0 ${box.w} ${box.h}`, class: 'sheetboard', role: 'img', 'aria-label': 'Drawing area' });
  const paint = () => { board.replaceChildren(...strokes(list)); back.disabled = !list.length && !gone.length; };
  const spot = e => { const b = board.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * box.w, ((e.clientY - b.top) / b.height) * box.h].map(n => Math.round(n * 10) / 10); };
  const before = () => { gone.push([...list]); if (gone.length > 60) gone.shift(); changed = true; };
  const rub = e => { const p = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.parentNode === board); if (!p) return; const i = [...board.children].indexOf(p); if (!line.rubbed) before(); line.rubbed = true; list = list.filter((_, j) => j !== i); paint(); };
  board.addEventListener('pointerdown', e => {
    if (line) return; e.preventDefault(); board.setPointerCapture(e.pointerId);
    if (kit.tool === 'rubber') { line = { rub: true, id: e.pointerId }; return rub(e); }
    pts = [spot(e)]; line = { c: kit.c, w: Math.round((kit.tool === 'wash' ? Math.max(14, kit.w * 2) : kit.w) * k * 10) / 10, ...(kit.tool === 'wash' ? { o: wash } : {}), d: thin(pts), id: e.pointerId }; board.append(...strokes([line]));
  });
  board.addEventListener('pointermove', e => {
    if (!line || e.pointerId !== line.id) return;
    if (line.rub) return rub(e);
    for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = spot(x), l = pts.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 1.6 * k) pts.push(p); }
    line.d = thin(pts); board.lastChild.setAttribute('d', line.d);
  });
  const end = e => {
    if (!line || e.pointerId !== line.id) return; const { id, ...s } = line; line = null;
    if (s.rub) return;
    if (JSON.stringify(list).length + s.d.length > 84000) { toast('This drawing is full. Start another one for the rest.'); return paint(); }
    before(); list = [...list, s]; paint();
  };
  board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
  const back = h('button', { type: 'button', onclick: () => { if (!gone.length) return; list = gone.pop(); changed = true; paint(); } }, 'Undo');
  const colours = h('div', { class: 'inks', role: 'group', 'aria-label': 'Colour' }, COLOURS.map(([c, n]) => h('button', { type: 'button', 'data-k': 'c' + c, 'aria-label': n, title: n, vars: { paint: c }, onclick: () => { kit.c = c; if (kit.tool === 'rubber') kit.tool = 'pen'; show(); } })));
  const own = h('input', { type: 'color', 'aria-label': 'Your own colour', title: 'Your own colour', value: kit.c, oninput: e => { kit.c = e.target.value; if (kit.tool === 'rubber') kit.tool = 'pen'; show(); } });
  colours.append(own);
  const choice = (name, key, options) => h('div', { class: 'switch', role: 'group', 'aria-label': name }, options.map(([v, l]) => h('button', { type: 'button', 'data-k': key + v, onclick: () => { kit[key] = v; show(); } }, l)));
  const tools = h('div', { class: 'sheettools' }, colours, h('div', { class: 'row' }, choice('Tool', 'tool', [['pen', 'Pen'], ['wash', 'Wash'], ['rubber', 'Rubber']]), choice('Thickness', 'w', WIDTHS)));
  const show = () => { for (const b of tools.querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', String(['c' + kit.c, 'tool' + kit.tool, 'w' + kit.w].includes(b.dataset.k))); };
  const sheet = h('dialog', { class: 'drawsheet', 'aria-label': 'Draw' }, h('div', { class: 'sheettop' }, h('button', { type: 'button', class: 'quiet', onclick: () => { keep = false; sheet.close(); } }, 'Throw away'), back, h('button', { type: 'button', class: 'primary', onclick: () => sheet.close() }, 'Keep it')), h('div', { class: 'boardwrap' }, board), tools);
  document.body.append(sheet); paint(); show(); sheet.showModal();
  // However it closes, also with the phone's Back button, the drawing is kept unless it was thrown away on purpose.
  return new Promise(yes => sheet.addEventListener('close', () => { sheet.remove(); yes(keep && changed && list.length ? JSON.stringify({ w: box.w, h: box.h, strokes: list }) : null); }));
}
