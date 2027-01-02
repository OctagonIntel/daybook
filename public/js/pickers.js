// Our own calendar and clock for choosing a day or a time. core.js turns every date and time box into one of these, so pages just ask for
// an input of that type and read its value as always: 2027-01-31 or 18:30.
import { today, addDays, addMonths, monthStart, monthEnd, weekday, fmt, range } from './dates.js';

const DAY = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, two = n => String(n).padStart(2, '0'), plain = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
let make, first = () => 1, open = null; // given by core.js: how to build elements, and the day your week starts on
export const setUp = (h, start) => { make = h; first = start; };
document.addEventListener('signed-out', () => open?.close());

// A box that shows "Sat 2 Jan 2027" and holds 2027-01-02. Typing is turned off; a tap, Enter, Space or the down arrow opens the picker.
export function dress(el, kind) {
  let held = ''; const good = kind === 'date' ? DAY : TIME, show = v => (kind === 'time' ? v : v ? fmt(v, { weekday: 'short', day: 'numeric', month: 'short', year: v.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }) : '');
  Object.defineProperty(el, 'value', { get: () => held, set: v => { held = good.test(v) ? v : ''; plain.set.call(el, show(held)); } });
  el.type = 'text'; el.classList.add('picker', kind + 'pick'); el.setAttribute('inputmode', 'none'); el.setAttribute('autocomplete', 'off'); el.setAttribute('aria-haspopup', 'dialog'); if (!el.placeholder) el.placeholder = kind === 'date' ? 'Pick a day' : 'Pick a time';
  const go = () => { if (!el.disabled) picker(el, kind); };
  el.addEventListener('beforeinput', e => e.preventDefault()); el.addEventListener('click', go); el.addEventListener('keydown', e => { if (['Enter', ' ', 'ArrowDown'].includes(e.key)) { e.preventDefault(); go(); } else if (['Backspace', 'Delete'].includes(e.key) && !el.required && held) { e.preventDefault(); say(el, ''); } });
}
function say(el, v) { if (el.value === v) return; el.value = v; for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true })); }

function picker(el, kind) {
  open?.close();
  const key = el.dataset.k, name = el.getAttribute('aria-label') || el.closest('label')?.firstChild?.textContent?.trim() || (kind === 'date' ? 'Pick a day' : 'Pick a time');
  const box = make('dialog', { class: `pickbox pick-${kind}`, 'aria-label': name }), close = () => box.close(), done = v => { close(); say(el, v); };
  open = { close };
  box.addEventListener('click', e => { if (e.target === box) close(); }); box.addEventListener('close', () => { box.remove(); open = null; setTimeout(() => { const to = el.isConnected ? el : key && [...document.querySelectorAll('[data-k]')].find(x => x.dataset.k === key); to?.focus({ preventScroll: true }); }, 20); });
  const foot = (...more) => make('div', { class: 'pickfoot' }, !el.required && el.value && make('button', { type: 'button', class: 'quiet', onclick: () => done('') }, 'Clear'), make('span', { class: 'gap' }), more);
  document.body.append(box); (kind === 'date' ? days : hours)({ el, box, done, close, foot, name }); box.showModal(); box.querySelector('[data-first]')?.focus();
}

// ---------- a day ----------
function days({ el, box, done, close, foot, name }) {
  const min = DAY.test(el.min) ? el.min : '', max = DAY.test(el.max) ? el.max : '', fits = d => (!min || d >= min) && (!max || d <= max), hold = d => (min && d < min ? min : max && d > max ? max : d);
  let at = hold(el.value || today()), month = monthStart(at), years = false;
  const turn = n => { month = addMonths(month, n); at = hold(month.slice(0, 8) + at.slice(8) > monthEnd(month) ? monthEnd(month) : month.slice(0, 8) + at.slice(8)); draw(); };
  const keys = e => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (by) at = hold(addDays(at, by)); else if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); return turn((e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1)), focus(); } else return; e.preventDefault(); month = monthStart(at); draw(); focus(); };
  const focus = () => box.querySelector('[data-first]')?.focus();
  function draw() {
    const start = addDays(month, -((weekday(month) - first() + 7) % 7)), list = range(start, addDays(start, 41)), y = Number(month.slice(0, 4));
    const top = make('div', { class: 'picktop' }, make('button', { type: 'button', class: 'quiet', 'aria-label': years ? 'Previous year' : 'Previous month', onclick: () => turn(years ? -12 : -1) }, '‹'), make('button', { type: 'button', class: 'quiet pickname', 'aria-live': 'polite', 'aria-expanded': String(years), 'aria-label': `${fmt(month, { month: 'long', year: 'numeric' })}, choose another month`, onclick: () => { years = !years; draw(); } }, years ? String(y) : fmt(month, { month: 'long', year: 'numeric' }), ' ▾'), make('button', { type: 'button', class: 'quiet', 'aria-label': years ? 'Next year' : 'Next month', onclick: () => turn(years ? 12 : 1) }, '›'));
    box.replaceChildren(make('p', { class: 'meta pickfor' }, name), top, years
      ? make('div', { class: 'pickmonths' }, Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${two(i + 1)}-01`).map(m => make('button', { type: 'button', 'aria-pressed': String(m === month), onclick: () => { years = false; month = m; turn(0); focus(); } }, fmt(m, { month: 'short' }))))
      : make('div', { class: 'pickdays', onkeydown: keys }, list.slice(0, 7).map(d => make('span', { 'aria-hidden': 'true' }, fmt(d, { weekday: 'narrow' }))), list.map(d => make('button', { type: 'button', class: (d.slice(0, 7) !== month.slice(0, 7) ? 'out' : '') + (d === today() ? ' today' : ''), disabled: !fits(d), tabindex: d === at ? 0 : -1, 'data-first': d === at, 'aria-pressed': String(d === el.value), 'aria-label': fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), onclick: () => done(d) }, String(Number(d.slice(8)))))),
    foot(make('button', { type: 'button', class: 'quiet', onclick: close }, 'Cancel'), fits(today()) && make('button', { type: 'button', onclick: () => done(today()) }, 'Today')));
  }
  draw();
}

// ---------- a time ----------
// A bamboo steamer for a face and a chopstick for a hand. The outer ring is 1 to 12, the inner one 13 to 00.
const NS = 'http://www.w3.org/2000/svg', s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
function hours({ el, box, done, close, foot, name }) {
  const d = new Date(); let [h, m] = (el.value || `${two((d.getHours() + 1) % 24)}:00`).split(':').map(Number), part = 'h', down = false;
  const top = make('div', { class: 'picktime' }), face = s('svg', { viewBox: '0 0 240 240', class: 'pickclock', 'aria-hidden': 'true' });
  const spin = (k, by) => { if (k === 'h') h = (h + by + 24) % 24; else m = (m + by + 60) % 60; part = k; draw(); };
  const half = k => make('button', { type: 'button', role: 'spinbutton', class: 'pickhalf', 'data-k': 'pick' + k, 'data-first': k === part, 'aria-label': k === 'h' ? 'Hour' : 'Minutes', 'aria-valuemin': '0', 'aria-valuemax': k === 'h' ? '23' : '59', 'aria-valuenow': String(k === 'h' ? h : m), 'aria-valuetext': two(k === 'h' ? h : m), 'aria-current': k === part ? 'true' : null, onclick: () => { part = k; draw(); }, onkeydown: e => {
    const by = { ArrowUp: 1, ArrowDown: -1, PageUp: k === 'h' ? 6 : 15, PageDown: k === 'h' ? -6 : -15 }[e.key]; if (by) { e.preventDefault(); return spin(k, by); } if (e.key === 'Enter') { e.preventDefault(); return done(`${two(h)}:${two(m)}`); }
    if (/^\d$/.test(e.key)) { e.preventDefault(); const was = k === 'h' ? h : m, next = (was % 10) * 10 + Number(e.key), v = next < (k === 'h' ? 24 : 60) ? next : Number(e.key); if (k === 'h') h = v; else m = v; part = k; draw(); } } }, two(k === 'h' ? h : m));
  function draw() {
    const was = document.activeElement?.dataset?.k; top.replaceChildren(make('div', { class: 'pickspin' }, half('h'), h24(1, 'h')), make('span', { class: 'colon', 'aria-hidden': 'true' }, ':'), make('div', { class: 'pickspin' }, half('m'), h24(1, 'm'))); if (was?.startsWith('pick')) top.querySelector(`[data-k=pick${part}]`)?.focus();
    const n = part === 'h' ? h : m, inner = part === 'h' && (h === 0 || h > 12), turn = ((part === 'h' ? (n % 12) / 12 : n / 60) * 360 * Math.PI) / 180, r = inner ? 52 : 84, tip = [120 + Math.sin(turn) * r, 120 - Math.cos(turn) * r], at = (i, of, ring) => [120 + Math.sin((i / of) * 2 * Math.PI) * ring, 120 - Math.cos((i / of) * 2 * Math.PI) * ring];
    const word = (t, [x, y], on, small) => s('text', { x, y, class: (on ? 'on' : '') + (small ? ' small' : '') }, t);
    face.replaceChildren(s('circle', { cx: 120, cy: 120, r: 116, class: 'rim' }), s('circle', { cx: 120, cy: 120, r: 104, class: 'plate' }), s('path', { d: `M120 120L${tip[0]} ${tip[1]}`, class: 'stick' }), s('circle', { cx: tip[0], cy: tip[1], r: 17, class: 'bead' }), s('circle', { cx: 120, cy: 120, r: 6, class: 'pin' }),
      ...(part === 'h' ? Array.from({ length: 12 }, (_, i) => i + 1).flatMap(i => [word(String(i), at(i, 12, 84), h === i), word(two((i + 12) % 24), at(i, 12, 52), h === (i + 12) % 24, true)]) : Array.from({ length: 12 }, (_, i) => word(two(i * 5), at(i, 12, 84), m === i * 5))));
  }
  const h24 = (by, k) => make('span', { class: 'pickarrows' }, [['+', 1], ['−', -1]].map(([l, n]) => make('button', { type: 'button', class: 'quiet', tabindex: -1, 'aria-label': `${k === 'h' ? 'Hour' : 'Minute'} ${n > 0 ? 'later' : 'earlier'}`, onclick: () => spin(k, n * by) }, l)));
  const read = e => { const b = face.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 240 - 120, y = ((e.clientY - b.top) / b.height) * 240 - 120, turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1; if (part === 'h') { const i = Math.round(turn * 12) % 12; h = Math.hypot(x, y) < 68 ? (i ? i + 12 : 0) : i || 12; } else m = e.type === 'pointerdown' ? (Math.round(turn * 12) % 12) * 5 : Math.round(turn * 60) % 60; draw(); };
  face.addEventListener('pointerdown', e => { e.preventDefault(); down = true; face.setPointerCapture(e.pointerId); read(e); }); face.addEventListener('pointermove', e => { if (down && Math.hypot(e.movementX, e.movementY) > 0) read(e); });
  face.addEventListener('pointerup', () => { if (!down) return; down = false; if (part === 'h') { part = 'm'; draw(); } }); face.addEventListener('pointercancel', () => { down = false; });
  draw(); box.replaceChildren(make('p', { class: 'meta pickfor' }, name), top, face, foot(make('button', { type: 'button', class: 'quiet', onclick: close }, 'Cancel'), make('button', { type: 'button', class: 'primary', onclick: () => done(`${two(h)}:${two(m)}`) }, 'Set')));
}
