// Pull the page down to refresh: everything slides down, Bao says something kind, and letting go far enough fetches what's new.
import { h, link, refresh, settings, act, can } from './core.js';
import { bao } from './modules/bao.js';
import { dragging } from './drag.js';

export const KIND = ['You’re doing better than you think.', 'One thing at a time is still moving.', 'Small steps count. I have very small legs.', 'You don’t have to earn rest.', 'Slow is fine. Dumplings take time.', 'Look how far you’ve come.', 'Today only needs to be today.', 'You’ve handled every hard day so far.', 'Soft is not the same as weak.', 'Somebody is glad you exist. Me, for one.', 'Done beats perfect. Ask any pancake.', 'It’s okay to start again. As often as you like.', 'You’re allowed to be proud of little things.', 'Drink some water. You’re basically soup.', 'Unclench your jaw. There you go.', 'What you did yesterday was enough.', 'Nobody has it all worked out. Not even noodles.', 'Be as kind to you as you are to others.', 'Warm things take a while. So do good ones.', 'I believe in you. I have no other hobbies.'];
const FAR = 84, calm = matchMedia('(prefers-reduced-motion: reduce)'), root = document.documentElement, strip = document.getElementById('pull');
// A box you're typing in keeps its own touches; otherwise the pull may start on one.
const SKIP = '.whours, .palbody, input:focus, textarea:focus, input[type=range], dialog, .room, .board-draw, .chatlog, .scroll, .top nav, #pal';
let start = null, on = false, busy = false, far = 0, last = -1;

const wait = ms => new Promise(r => setTimeout(r, ms));
const say = text => { strip.querySelector('.meta').textContent = text; };
function slide(px) { far = px; root.style.setProperty('--pull', `${Math.round(px)}px`); }
function open() {
  on = true;
  last = (last + 1 + Math.floor(Math.random() * (KIND.length - 1))) % KIND.length; // never the same one twice running
  strip.replaceChildren(...[can('bao.on') && bao('happy'), h('div', {}, h('p', {}, KIND[last]), h('p', { class: 'meta', role: 'status' }, 'Keep pulling to refresh'))].filter(Boolean));
  strip.hidden = false; root.classList.add('pulling');
}
async function close() {
  root.classList.add('settling'); slide(0);
  await wait(calm.matches ? 0 : 260);
  root.classList.remove('pulling', 'settling'); root.style.removeProperty('--pull'); strip.hidden = true; on = false;
}
addEventListener('touchstart', e => {
  start = !busy && !on && e.touches.length === 1 && scrollY <= 0 && !['locked', 'setup'].includes(link.state) && !e.target.closest(SKIP) ? [e.touches[0].clientX, e.touches[0].clientY] : null;
}, { passive: true });
addEventListener('touchmove', e => {
  if (!start) return; if (dragging()) { start = null; return; }
  const x = e.touches[0].clientX - start[0], y = e.touches[0].clientY - start[1];
  if (!on) { if (Math.abs(y) < 6 && Math.abs(x) < 6) return; if (y <= 0 || Math.abs(x) > y || scrollY > 0) { start = null; return; } open(); }
  if (e.cancelable) e.preventDefault();
  slide(Math.max(0, 150 * (1 - Math.exp(-y / 190)))); // gets heavier the further you pull
  const ready = far >= FAR;
  if (ready !== strip.classList.contains('ready')) { strip.classList.toggle('ready', ready); say(ready ? 'Let go to refresh' : 'Keep pulling to refresh'); if (ready) navigator.vibrate?.(10); }
}, { passive: false });
async function end() {
  if (!on || busy) { start = null; return; }
  start = null;
  const go = far >= FAR;
  strip.classList.remove('ready');
  if (!go) return close();
  busy = true; root.classList.add('settling'); slide(FAR); strip.classList.add('going'); say('Fetching what’s new…');
  await Promise.all([refresh(), wait(900)]); // long enough to read the kind words
  say(link.state === 'online' ? 'All up to date' : 'No connection. Everything is safe on this device');
  strip.classList.remove('going');
  navigator.serviceWorker?.getRegistration?.().then(r => r?.update()).catch(() => {});
  await wait(link.state === 'online' ? 700 : 1600);
  await close(); busy = false;
}
addEventListener('touchend', end); addEventListener('touchcancel', () => { far = 0; end(); });
