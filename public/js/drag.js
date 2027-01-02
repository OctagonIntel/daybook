// Picking things up: with a mouse by moving them, with a finger by holding them for a moment first, so scrolling still works.
let now = null;
export const dragging = () => !!now?.on;
document.addEventListener('touchmove', e => { if (now?.on) e.preventDefault(); }, { passive: false });
addEventListener('dragstart', e => { if (now) e.preventDefault(); });
// Letting go counts as a tap in some browsers. That one is ignored.
let deaf = 0;
addEventListener('click', e => { if (Date.now() < deaf) { deaf = 0; e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('pointerdown', () => { deaf = 0; }, true);

// o: { el: what moves, hold: ms for a finger (0: straight away), ghost: false to draw nothing, start(), move(x, y, e), drop(x, y), held(): let go without moving, end() }
export function lift(e, o) {
  if (e.button || now || !e.isPrimary) return;
  const touch = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY, me = { on: false, moved: false }; let ghost, timer, x = x0, y = y0, roll;
  now = me;
  const begin = () => {
    me.on = true; if (touch) navigator.vibrate?.(15); getSelection()?.removeAllRanges();
    if (o.ghost !== false) { const r = o.el.getBoundingClientRect(); ghost = o.el.cloneNode(true); ghost.removeAttribute('data-k'); ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true; Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); document.body.append(ghost); }
    o.el.classList.add('lifted'); document.documentElement.classList.add('dragging'); o.start?.(); scroll();
  };
  // Near the top or bottom edge the page moves along.
  const scroll = () => { if (!me.on) return; const by = y < 70 ? -9 : y > innerHeight - 90 ? 9 : 0; if (by && me.moved && o.scroll !== false) { scrollBy(0, by); o.move?.(x, y); } roll = requestAnimationFrame(scroll); };
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return; x = ev.clientX; y = ev.clientY; const far = Math.hypot(x - x0, y - y0);
    if (!me.on) { if (touch ? o.hold !== 0 : false) { if (far > 8) finish(); return; } if (far < 6) return; begin(); }
    if (far > 6) me.moved = true; if (ghost) ghost.style.transform = `translate(${x - x0}px,${y - y0}px) rotate(1deg)`; if (me.moved) o.move?.(x, y, ev);
  };
  const finish = () => { clearTimeout(timer); cancelAnimationFrame(roll); for (const [t, f] of LISTEN) removeEventListener(t, f, true); ghost?.remove(); o.el.classList.remove('lifted'); document.documentElement.classList.remove('dragging'); if (now === me) now = null; if (me.on) { deaf = Date.now() + 400; } o.end?.(); };
  const up = ev => { if (ev.pointerId !== e.pointerId) return; const { on, moved } = me; finish(); if (on) { if (moved) o.drop?.(x, y); else o.held?.(); } };
  const cancel = ev => { if (ev.pointerId === e.pointerId) { const was = me.on; finish(); if (was) o.cancel?.(); } }, key = ev => { if (ev.key === 'Escape' && me.on) { ev.preventDefault(); ev.stopPropagation(); finish(); o.cancel?.(); } };
  const LISTEN = [['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['keydown', key]]; for (const [t, f] of LISTEN) addEventListener(t, f, true);
  if (touch && o.hold !== 0) timer = setTimeout(begin, o.hold || 380); else if (!touch && o.held) timer = setTimeout(() => { if (!me.on) begin(); }, 450);
}
// Changing places in a list or grid: the others make room as you go. done gets the new order of their names (data-id).
export function arrange(e, item, { done, over, held, hold }) {
  const list = item.parentElement, before = [...list.children], put = () => list.replaceChildren(...before); let spot = null;
  lift(e, { el: item, held, hold,
    move(x, y) {
      const el = document.elementsFromPoint(x, y), goal = over && el.map(t => t.closest?.(over.on)).find(Boolean); if (goal !== spot) { spot?.classList.remove('over'); goal?.classList.add('over'); spot = goal || null; } if (goal) return;
      const to = el.map(t => t.closest?.('[data-id]')).find(t => t && t !== item && t.parentElement === list); if (!to) return;
      const all = [...list.children], a = all.indexOf(item), b = all.indexOf(to), r = to.getBoundingClientRect(), past = a < b ? y > r.top + r.height * 0.35 || x > r.left + r.width / 2 : y < r.bottom - r.height * 0.35 || x < r.left + r.width / 2; if (past) list.insertBefore(item, a < b ? to.nextSibling : to);
    },
    drop() { spot?.classList.remove('over'); if (spot) { put(); return over.drop(spot, item.dataset.id); } const ids = [...list.children].map(c => c.dataset.id).filter(Boolean); if (ids.join() !== before.map(c => c.dataset.id).filter(Boolean).join()) done(ids, item.dataset.id); },
    cancel() { spot?.classList.remove('over'); put(); } });
}
// Which day is under the pointer, in any of the calendars.
export const dayAt = (x, y) => { for (const el of document.elementsFromPoint(x, y)) { if (el.matches('.sheets .cell')) return el.dataset.k.slice(1); const d = el.closest('[data-day]'); if (d) return d.dataset.day; } return ''; };
