// Bao around the app: walks to the tab you're on, reacts to what you log, keeps you company while things load.
// Lives outside the pages, so nothing here is rebuilt when they are.
import { h, act, requestRender, all, getAny, settings, today, fmt, link, waiting, watch, can, ui } from './core.js';
import { bao, baoName } from './modules/bao.js';
import { plansOn, isDone } from './modules/plans.js';
import { canTick } from './plan-dates.js';
import { journeys, status, away } from './modules/journeys.js';

const home = document.getElementById('pal'), calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 860px)');
const pick = list => list[Math.floor(Math.random() * list.length)];
const bubble = h('button', { class: 'bubble', role: 'status', hidden: true, onclick: () => { if (!can('chat.view')) return; bubble.hidden = true; ui.view = 'bao'; ui.baotab = 'talk'; requestRender(); } }), body = h('button', { class: 'palbody', onclick: () => tapped() });
home.append(bubble, body);
let mood = 'happy', look = '', x = null, lastSeen = Date.now(), moodTimer, talkTimer, downTimer, scrollTimer, taps = 0, job = '';
const mode = () => settings().pal || 'on', lively = () => mode() === 'on' && !calm.matches;

// ---------- what Bao says ----------
const SILLY = ['I am 80% filling and 20% opinions.', 'If I sit very still, I’m a paperweight.', 'I was steamed for this moment.', 'Do I look taller today? Be honest.', 'I tried yoga. I’m already a circle.', 'Someone called me a snack. Rude, but accurate.', 'I have no pockets. It’s my one regret.', 'I alphabetised your week. It didn’t help.', 'That tickles.', 'My hobbies are standing here and soup.'];
const RATED = [null, ['Rough one. I’m here, and I’m warm.', 'That sounds heavy. Tomorrow gets a fresh square.'], ['Noted. Some days are just filling.', 'A low one. Go easy tonight.'], ['Okay is a perfectly good day.', 'A solid, medium-sized day.'], ['A good one! I felt it in my dough.', 'Good day logged. I did a small spin.'], ['A great day! Putting that one in the steamer to keep warm.', 'Great! I’m telling the other dumplings.']];
const LINES = { plan: ['One less thing.', 'Ticked. Very satisfying.', 'Look at you go.'], eat: ['Nom.', 'I’ll pretend I don’t know those ingredients.', 'Please tell me that wasn’t a relative.'], study: ['Brain: steamed.', 'Another one for the shelf!'], workout: ['I did one squat in solidarity.', 'Strong. Like a good wrapper.', 'I’m sweating and I only watched.'], goal: ['A new adventure! I’ll pack snacks.', 'I’m in. Where do I stand?'] };
function useful() {
  const out = [], left = can('plans.add') ? plansOn(today()).filter(p => canTick(p) && !isDone(p, today())) : [];
  for (const g of can('goals.steps') ? journeys().filter(g => !g.done) : []) {
    const s = status(g);
    if (s.late.length) out.push(`“${s.late[0].title}” slipped past its date. Want to move it, or do a bit today?`);
    else if (s.next && g.due) out.push(`Next for ${g.title}: ${s.next.title}${s.next.date ? `, ${s.next.loose ? 'by the end of ' + fmt(s.next.date, { month: 'long' }) : away(s.next.date)}` : ''}.`);
  }
  if (left.length) out.unshift(left.length === 1 ? `Just “${left[0].title}” left today.` : `${left.length} plans left today. First up: ${left[0].title}.`);
  if (can('chat.view') && [0, 5, 6].includes(new Date().getDay()) && !act('chat.checked', today())) out.push('Shall we look back at the week? Tap this bubble.');
  return out;
}
function talk(text, ms = 4800) {
  bubble.textContent = text; bubble.title = can('chat.view') ? 'Tap to talk' : ''; bubble.hidden = false; stand(ms);
  clearTimeout(talkTimer); talkTimer = setTimeout(() => { bubble.hidden = true; }, ms);
}
function tapped() {
  wake(); move('boing');
  const tips = useful(), n = taps++;
  talk(tips.length && n % 2 === 0 ? tips[(n / 2) % tips.length] : pick(SILLY));
}

// ---------- what Bao does ----------
function draw() {
  const key = [mood, ui.view, baoName(), JSON.stringify(settings().wear || {}), all('drawing').length, can('bao.on')].join();
  if (key === look) return;
  look = key;
  body.replaceChildren(bao(mood, null, `${baoName()}. Tap to chat`, mood === 'nap' ? '' : ui.view));
}
function feel(m, ms) { mood = m; draw(); clearTimeout(moodTimer); if (ms) moodTimer = setTimeout(() => { mood = 'happy'; draw(); }, ms); }
// Stands up in full for a while, then goes back to peeking over the edge.
function stand(ms = 3000) { home.classList.add('up'); clearTimeout(downTimer); downTimer = setTimeout(() => { if (!job) home.classList.remove('up'); }, ms); }
function move(name) { if (calm.matches) return; body.classList.remove('boing', 'hop', 'peer', 'wave', 'munch'); void body.offsetWidth; body.classList.add(name); }
function wake() { lastSeen = Date.now(); if (mood === 'nap') feel('happy'); }
function walk() {
  const nav = document.querySelector('.top nav'), on = [...(nav?.querySelectorAll('[aria-current]') || [])].find(b => b.offsetWidth);
  if (!nav) return;
  const low = phone.matches, bar = nav.getBoundingClientRect(), tab = on?.getBoundingClientRect();
  home.style.setProperty('--floor', low ? `${Math.round(innerHeight - bar.top)}px` : '0px');
  const to = low && tab?.width ? tab.left + tab.width / 2 : innerWidth - 70;
  if (x !== null && Math.abs(to - x) < 2) return;
  const far = x === null ? 0 : Math.abs(to - x), ms = lively() ? Math.min(1100, 250 + far * 3) : 0;
  home.style.setProperty('--time', ms + 'ms'); home.style.setProperty('--x', to + 'px');
  // Keeps the speech bubble on screen when Bao stands near an edge.
  home.style.setProperty('--nudge', `${Math.round(Math.max(130 - to, 0) - Math.max(to + 130 - innerWidth, 0))}px`);
  if (ms && far) { home.classList.add('walking'); home.classList.toggle('left', to < x); stand(ms + 1400); setTimeout(() => home.classList.remove('walking'), ms); }
  x = to; crowded();
}
// Called while a screen is being built, so it waits for the new screen before looking at it.
let queued = null, page;
export function updatePal(signedIn) {
  if (queued === null) setTimeout(() => { const now = queued; queued = null; settle(now); }, 0);
  queued = signedIn;
}
function settle(signedIn) {
  const off = !signedIn || !can('bao.on') || mode() === 'off';
  home.hidden = off || !!document.querySelector('main .baosays, main .walker, main .chatbao, main .desk, main .room, .yay, .story'); // one Bao at a time
  if (off) return;
  if (ui.view !== page) { page = ui.view; if (!job) bubble.hidden = true; }
  draw();
  walk();
  home.classList.toggle('busy', !!job || link.state === 'connecting');
  if (!home.hidden) hello();
}
function hello() {
  if (link.state !== 'online' || !lively()) return;
  try { if (localStorage.getItem('daybook-hello') === today()) return; localStorage.setItem('daybook-hello', today()); } catch { return; }
  const hour = new Date().getHours();
  setTimeout(() => { move('wave'); talk(`${hour < 5 ? 'Still up?' : hour < 12 ? 'Morning!' : hour < 18 ? 'Hello again!' : 'Evening!'} ${useful()[0] || 'Nothing urgent. I checked twice.'}`, 7000); }, 900);
}
// A module can ask for company while something loads: { text } starts it, {} ends it.
document.addEventListener('bao', e => { job = e.detail.text || ''; home.classList.toggle('busy', !!job); if (job) talk(job, 20000); else { bubble.hidden = true; stand(800); } });

document.addEventListener('bao-says', e => { if (home.hidden || mode() !== 'on') return; wake(); feel('love', 4000); move('hop'); talk(e.detail, 6000); });

watch((ops, before) => {
  if (home.hidden || mode() === 'off') return;
  const does = (m, ms, motion, text) => { wake(); feel(m, ms); move(motion); stand(ms); if (text && mode() === 'on') talk(text); };
  for (const { id, patch } of ops) {
    const type = getAny(id)?.type, fresh = !before.get(id);
    if (type === 'day' && patch.rating) return does(patch.rating > 3 ? 'party' : patch.rating < 3 ? 'wait' : 'happy', 3500, patch.rating > 3 ? 'hop' : 'peer', pick(RATED[patch.rating]));
    if (type === 'step' && patch.done && !fresh) return does('party', 4000, 'hop');
    if (type === 'journey' && fresh) return does('party', 4000, 'hop', pick(LINES.goal));
    if (type === 'done' && patch.on) return does('party', 2500, 'hop', Math.random() < 0.5 && pick(LINES.plan));
    if ((type === 'eat' && fresh) || (type === 'meal' && patch.made)) return does('happy', 2500, 'munch', Math.random() < 0.5 && pick(LINES.eat));
    if (type === 'study' && fresh) return does('party', 3000, 'hop', pick(LINES.study));
    if (type === 'workout' && fresh) return does('party', 3000, 'hop', pick(LINES.workout));
  }
});

// On the Goals page Bao is out walking the path, and can be tapped there.
document.addEventListener('click', e => {
  const on = e.target.closest?.('.walker');
  if (!on) return;
  on.querySelector('.bubble')?.remove();
  const tips = useful(), says = h('p', { class: 'bubble', role: 'status' }, tips.length && taps % 2 === 0 ? tips[(taps / 2) % tips.length] : pick(SILLY));
  const at = parseFloat(on.style.getPropertyValue('--x')) || 0;
  says.style[at < 50 ? 'left' : 'right'] = `calc(${at < 50 ? at : 100 - at}% + 44px)`;
  taps++; on.append(says); setTimeout(() => says.remove(), 4800);
  if (!calm.matches) on.classList.remove('hop'), void on.offsetWidth, on.classList.add('hop');
});

// Bao only peeks where there's room: if a button or a box is underneath, he tucks down behind the bar.
function crowded() {
  if (home.hidden) return;
  const floor = innerHeight - (parseFloat(home.style.getPropertyValue('--floor')) || 0), half = phone.matches ? 30 : 38, tall = phone.matches ? 66 : 84;
  const under = [-half, 0, half].some(dx => [6, tall / 2, tall].some(up => document.elementsFromPoint(Math.min(innerWidth - 2, Math.max(1, x + dx)), floor - up).some(e => e.closest('main button, main input, main textarea, main select, main summary, main a, main label'))));
  home.classList.toggle('tuck', under && !job);
}
new MutationObserver(() => requestAnimationFrame(crowded)).observe(document.getElementById('app'), { childList: true, subtree: true });
// Ducks while you scroll or type, so nothing is ever covered for long.
const hush = () => { if (!job) bubble.hidden = true; };
addEventListener('pointerdown', e => { if (!home.contains(e.target)) hush(); }, true);
addEventListener('scroll', () => { hush(); home.classList.add('duck'); clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { home.classList.remove('duck'); crowded(); }, 700); }, { passive: true });
const typing = () => home.classList.toggle('away', phone.matches && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox');
addEventListener('focusin', typing); addEventListener('focusout', () => setTimeout(typing, 50));
addEventListener('resize', () => { x = null; walk(); });
addEventListener('pointerdown', wake, true);
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || home.hidden) return;
  lastSeen = Date.now();
  const b = body.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, far = Math.hypot(dx, dy) || 1;
  body.style.setProperty('--ex', `${((dx / far) * 2.5).toFixed(1)}px`); body.style.setProperty('--ey', `${((dy / far) * 2).toFixed(1)}px`);
}, { passive: true });
setInterval(() => {
  if (document.hidden || home.hidden || job) return;
  const idle = Date.now() - lastSeen, late = new Date().getHours() >= 23 || new Date().getHours() < 5;
  if (idle > (late ? 30000 : 90000)) return mood === 'nap' || feel('nap');
  if (lively() && !waiting() && Math.random() < 0.45) { move(pick(['peer', 'hop', 'wave'])); stand(2200); }
}, 15000);
