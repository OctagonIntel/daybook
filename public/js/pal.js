// Bao around the app: walks to the tab you're on, reacts to what you log, keeps you company while things load.
// Lives outside the pages, so nothing here is rebuilt when they are.
import { h, act, requestRender, all, get, set, getAny, settings, today, fmt, link, waiting, watch, can, ui } from './core.js';
import { bao, baoName, special, manner, plainBun } from './modules/bao.js';
import { lift } from './drag.js';
import { thrown, flight, swing, TICKLED, TOSSED, EATEN, DIZZY, BETTER } from './toss.js';
import { plansOn, isDone } from './modules/plans.js';
import { canTick } from './plan-dates.js';
import { played, learned, perform } from './tricks.js';
import { journeys, status, away } from './modules/journeys.js';

const home = document.getElementById('pal'), calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 860px)');
const pick = list => list[Math.floor(Math.random() * list.length)];
const bubble = h('button', { class: 'bubble', role: 'status', hidden: true, onclick: () => { if (!can('chat.view')) return; bubble.hidden = true; ui.view = 'bao'; ui.baotab = 'talk'; requestRender(); } }), body = h('button', { class: 'palbody', onclick: () => tapped() });
home.append(bubble, body);
let mood = 'happy', look = '', x = null, lastSeen = Date.now(), moodTimer, talkTimer, downTimer, scrollTimer, taps = 0, job = '';
const mode = () => settings().pal || 'on', lively = () => mode() === 'on' && !calm.matches;

// ---------- what Bao says ----------
const SILLY = ['I am 80% filling and 20% opinions.', 'If I sit very still, I’m a paperweight.', 'I was steamed for this moment.', 'Do I look taller today? Be honest.', 'I tried yoga. I’m already a circle.', 'Someone called me a snack. Rude, but accurate.', 'I have no pockets. It’s my one regret.', 'I alphabetised your week. It didn’t help.', 'That tickles.', 'My hobbies are standing here and soup.'];
const GENTLE = ['I’m glad you’re here.', 'No rush. I’ve got all day.', 'You’re doing fine.', 'Have you had some water?', 'One small thing is plenty.'];
const chatter = () => { const day = special(); return day && Math.random() < 0.5 ? pick(day.lines) : manner() === 'silly' ? pick(SILLY) : manner() === 'gentle' ? pick(GENTLE) : useful()[0] || 'All quiet.'; };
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
// A few quick taps in a row tickle him.
const known = () => learned(played(get('play'), get('treats')));
// Something he can do, if there's room to stand up for it.
function trick(t, ms = 3200, sure = false) { if (!t || calm.matches || carried || falling || home.hidden || (!sure && home.classList.contains('tuck'))) return false; wake(); stand(ms); home.classList.add('tricking'); perform(body, t.id, plainBun).then(() => home.classList.remove('tricking')); return true; }
// Every bit of play counts towards the next one. was: what he knew before.
function grew(was) { const t = known().find(x => !was.some(y => y.id === x.id)); if (!t) return false; setTimeout(() => { feel('party', 4000); talk(`I learned something! ${t.name}: ${t.say}`, 6000); trick(t, 4500, true); }, 1500); return true; }
function play() { const was = known(); set('play', { type: 'play', n: (get('play')?.n || 0) + 1 }); return grew(was); }
let pokes = [];
function tickled() { const t = Date.now(); pokes = [...pokes.filter(x => t - x < 1300), t]; if (pokes.length < 3) return false; wake(); feel('party', 2600); move('giggle'); if (pokes.length === 3 || pokes.length % 4 === 0) talk(pick(TICKLED), 3000); if (pokes.length === 3) play(); return true; }
function tapped() {
  if (tickled()) return;
  wake(); move('boing');
  const tips = useful(), n = taps++;
  talk(tips.length && n % 2 === 0 ? tips[(n / 2) % tips.length] : chatter());
}

// ---------- what Bao does ----------
function draw() {
  const key = [mood, today(), special()?.id, settings().dough, settings().cheeks, settings().palsize, ui.view, baoName(), JSON.stringify(settings().wear || {}), all('drawing').length, can('bao.on')].join();
  if (key === look) return;
  look = key;
  home.dataset.size = settings().palsize || 'normal';
  body.replaceChildren(bao(mood, null, `${baoName()}. Tap to chat`, ['nap', 'sick', 'scared', 'shock', 'shy'].includes(mood) ? '' : ui.view));
}
function feel(m, ms) { mood = m; draw(); clearTimeout(moodTimer); if (ms) moodTimer = setTimeout(() => { mood = 'happy'; draw(); }, ms); }
// Stands up in full for a while, then goes back to peeking over the edge.
function stand(ms = 3000) { home.classList.add('up'); clearTimeout(downTimer); downTimer = setTimeout(() => { if (!job) home.classList.remove('up'); }, ms); }
function move(name) { if (calm.matches) return; body.classList.remove('boing', 'hop', 'peer', 'wave', 'munch', 'giggle'); void body.offsetWidth; body.classList.add(name); }
function wake() { lastSeen = Date.now(); if (mood === 'nap') feel('happy'); }
function walk() {
  if (perch()) return;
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
// ---------- his spot on a block ----------
// Pick him up and set him down on top of anything with an edge. One spot for each page, kept on this device only.
const KEY = 'daybook-spot', BLOCKS = 'main .card, main .day, main .sheets, main .week, main .coming, main .countdowns, main .block, main .journey, main .tile, main .moregrid button, main .notecard, main .list > li, main .fold, main .whoami, main .setgrid button, main .themes button, main .pad, main .studying, main .meet';
let spots = null, spot = null, carried = false, falling = null;
const blocks = () => [...document.querySelectorAll(BLOCKS)].filter(b => b.offsetWidth > 60);
const readSpots = () => { if (!spots) { try { spots = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { spots = {}; } } return spots; };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(spots)); } catch { /* blocked: until the app closes */ } };
const where = () => [ui.view, ui.view === 'calendar' ? (ui.mode === 'week' ? 'week' : '') : ui.noteopen && ui.view === 'notes' ? 'note' : ui.view === 'settings' ? ui.setpage : ''].filter(Boolean).join('/');
document.addEventListener('signed-out', () => { falling?.cancel(); falling = null; spots = null; spot = null; home.classList.remove('perched'); });
document.addEventListener('bao-home', () => { spots = {}; keep(); leave(); talk('Coming!'); });
const leave = () => { if (spot) hush(); spot = null; home.classList.remove('perched', 'low'); x = null; walk(); };
// Somewhere along the top edge where he's not in front of anything you might want to tap.
// He makes himself smaller if that helps, and may lean over the lower edge of something big, never over a small button.
function room(b, want) { for (const fit of [1, 0.82, 0.66]) { const at = along(b, want, fit); if (at !== null) return { at, fit }; } return null; }
function along(b, want, fit) {
  const half = (body.offsetWidth * fit) / 2, tall = body.offsetHeight * fit, top = b.top + scrollY, CONTROLS = 'main button, main input, main textarea, main select, main summary, main a, main label, main [contenteditable]' + (scrollY < 60 ? ', .top button' : '');
  const busy = [...document.querySelectorAll(CONTROLS)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.bottom > b.top - tall + 4 && r.top < b.top - 1 && (r.height < 44 || r.bottom - (b.top - tall) > r.height * 0.45)), free = at => at - half >= 2 && at + half <= document.documentElement.clientWidth - 2 && !busy.some(r => r.left < at + half - 5 && r.right > at - half + 5);
  if (top < tall + 4) return null; for (let d = 0; d < b.width; d += 8) for (const at of [want + d, want - d]) if (at >= b.left + 8 && at <= b.right - 8 && free(at)) return at; return null;
}
function perch() {
  if (carried || falling) return true; const s = readSpots()[where()], el = s && blocks()[s.i], b = el?.getBoundingClientRect(), got = b && room(b, b.left + b.width * s.f), at = got?.at;
  if (!got) { if (spot) leave(); return false; }
  spot = s; home.style.setProperty('--fit', got.fit); home.classList.add('perched'); home.classList.remove('tuck', 'walking'); home.style.setProperty('--px', `${Math.round(at + scrollX)}px`); home.style.setProperty('--py', `${Math.round(b.top + scrollY + 3)}px`);
  home.classList.toggle('low', b.top + scrollY < body.offsetHeight + 90); home.style.setProperty('--nudge', `${Math.round(Math.max(130 - at, 0) - Math.max(at + 130 - innerWidth, 0))}px`);
  return true;
}
// Let go, and he drops: down to the first edge below him with room, or else all the way to the bar. He never jumps sideways to get there.
const bar = () => { const nav = document.querySelector('.top nav'); return phone.matches && nav ? nav.getBoundingClientRect().top : innerHeight; };
function landing(cx, feet) {
  for (const { el, b } of blocks().map(el => ({ el, b: el.getBoundingClientRect() })).filter(({ b }) => cx > b.left && cx < b.right && b.top > Math.max(40, feet - 30) && b.top < bar() - 12).sort((p, q) => p.b.top - q.b.top)) { const got = room(b, cx); if (got && Math.abs(got.at - cx) < 90) return { el, b, ...got }; }
  return null;
}
// Falls dx, dy pixels into the place where he already stands, with one small bounce. Worked out frame by frame, so it speeds up like a real fall.
function fall(dx, dy, fit, done) {
  const end = () => { falling = null; home.classList.remove('falling'); done(); }; if (calm.matches || Math.abs(dy) + Math.abs(dx) < 3) return end();
  const G = 0.0032, hop = dy > 0 ? dy + 8 : 0, up = hop ? Math.sqrt(2 * G * hop) : 0, drop = hop ? (up + Math.sqrt(2 * G * 8)) / G : Math.sqrt((2 * -dy) / G), back = Math.min(0.32, (hop ? 0.3 : G * drop) * 0.24), rise = (2 * back) / G, all = drop + rise, n = Math.ceil(all / 16);
  const at = t => (t >= drop ? -(back * (t - drop) - (G * (t - drop) ** 2) / 2) : dy - up * t + (G * t * t) / 2);
  const frames = Array.from({ length: n + 1 }, (_, i) => { const t = (all * i) / n, left = Math.max(0, 1 - t / drop), size = (1 + (fit - 1) * (1 - left)) / fit; return { transform: `translate(${((dx * left) / fit).toFixed(1)}px, ${(Math.min(at(t), hop ? dy : 0) / fit).toFixed(1)}px) scale(${size.toFixed(3)}) rotate(${(Math.sin(left * 6) * 7 * left).toFixed(1)}deg)` }; });
  home.classList.add('falling'); const run = (falling = body.animate(frames, { duration: all })), thud = setTimeout(() => { if (falling === run) move('boing'); }, drop); run.onfinish = end; run.oncancel = () => clearTimeout(thud);
}
// Thrown: he flies, bounces off the sides, and comes down on whatever he meets first. path: where his feet are, every 16 ms.
function fly(path, fit, done) {
  const last = path.at(-1), turn = Math.sign(last.x - path[0].x || 1) * 360 * Math.max(1, Math.round(path.length / 70)) * (known().some(t => t.id === 'double') ? 2 : 1), end = () => { falling = null; home.classList.remove('falling'); move('boing'); done(); };
  home.classList.add('falling');
  const run = (falling = body.animate(path.map((p, i) => { const k = i / (path.length - 1); return { transform: `translate(${((p.x - last.x) / fit).toFixed(1)}px, ${((p.y - last.y) / fit).toFixed(1)}px) scale(${((1 + (fit - 1) * k) / fit).toFixed(3)}) rotate(${(turn * k).toFixed(0)}deg)` }; }), { duration: path.length * 16 })); run.onfinish = end;
}
let trail = [], swung = {}, dizzy = false, easing;
// His face while he's in your hand. Once he's dizzy he stays dizzy until he's had a rest.
function held(level) { if (level === 2) dizzy = true; const m = dizzy ? 'sick' : level ? 'scared' : 'party'; if (m !== mood) feel(m); }
function settled() { if (!dizzy) { feel('happy'); return false; } dizzy = false; feel('sick', 6000); stand(6000); if (mode() === 'on') talk(pick(DIZZY), 4200); return true; }
body.addEventListener('pointerdown', e => lift(e, { el: body, ghost: false, hold: 0,
  start() { falling?.cancel(); falling = null; home.classList.remove('falling'); trail = []; swung = {}; dizzy = false; carried = true; wake(); hush(); home.classList.add('carried'); home.classList.remove('perched', 'tuck', 'duck', 'walking'); home.style.setProperty('--cx', `${e.clientX}px`); home.style.setProperty('--cy', `${e.clientY}px`); feel('party'); },
  move(cx, cy) { trail.push({ x: cx, y: cy, t: performance.now() }); if (trail.length > 12) trail.shift(); held(swing(swung, cx, cy, performance.now())); clearTimeout(easing); easing = setTimeout(() => { if (carried) { swung = {}; held(0); } }, 500); home.style.setProperty('--cx', `${cx}px`); home.style.setProperty('--cy', `${cy}px`); },
  drop(cx, cy) {
    const v = calm.matches ? null : thrown(trail, performance.now()), edges = v && blocks().map(b => b.getBoundingClientRect()), path = v && flight({ x: cx, y: cy + 34 }, v, { left: 34, right: document.documentElement.clientWidth - 34, top: 76, floor: bar(), lands: (x, a, b) => { if (!edges.some(r => r.top > a && r.top <= b && x > r.left && x < r.right)) return null; const t = landing(x, a + 30); return t && t.b.top <= b ? t : null; } });
    const say = () => { if (path && play()) return; if (path && mode() === 'on' && Math.random() < 0.7) talk(pick(TOSSED), 3200); else if (!path && manner() === 'silly' && Math.random() < 0.6) talk(pick(['Nice view from here.', 'This is my block now.', 'Is this seat taken?', 'I can see your whole week.'])); };
    if (!dizzy) feel((v && Math.hypot(v.x, v.y) > 1.7) || (!v && bar() - cy > 380) ? 'scared' : 'party');
    if (path) cx = path.at(-1).x;
    const feet = cy + 34, t = path ? path.on : landing(cx, feet); carried = false; home.classList.remove('carried'); readSpots();
    if (t) { spots[where()] = { i: blocks().indexOf(t.el), f: Math.min(0.98, Math.max(0.02, (t.at - t.b.left) / t.b.width)) }; keep(); perch(); const sat = () => { const ill = settled(); perch(); if (ill) { if (path) play(); } else say(); }; if (path) { path.push({ x: t.at, y: t.b.top + 3 }); return fly(path, t.fit, sat); } return fall(cx - t.at, feet - t.b.top - 3, t.fit, sat); }
    // Nothing in the way: he lands on the bar right there, and walks back to his place.
    delete spots[where()]; keep(); spot = null; home.classList.remove('perched', 'low'); x = cx; home.style.setProperty('--time', '0ms'); home.style.setProperty('--x', `${cx}px`); home.style.setProperty('--floor', `${Math.round(innerHeight - bar())}px`); stand(1800);
    const back = () => { const ill = settled(); if (ill && !path) return void setTimeout(() => { if (!carried && !falling) walk(); }, 1500); if (path) { if (ill) play(); else say(); setTimeout(() => { if (!carried && !falling) walk(); }, 900); } else walk(); }; if (path) fly(path, 1, back); else fall(0, Math.min(0, feet - bar()), 1, back);
  },
  cancel() { carried = false; dizzy = false; home.classList.remove('carried'); feel('happy'); leave(); } }));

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
  if (link.state !== 'online' || !lively() || settings().nogreet) return;
  try { if (localStorage.getItem('daybook-hello') === today()) return; localStorage.setItem('daybook-hello', today()); } catch { return; }
  const hour = new Date().getHours();
  setTimeout(() => { const day = special(); if (day) feel(day.mood, 7000); move(day ? 'hop' : 'wave'); talk(`${hour < 5 ? 'Still up?' : hour < 12 ? 'Morning!' : hour < 18 ? 'Hello again!' : 'Evening!'} ${day?.lines[0] || useful()[0] || 'Nothing urgent. I checked twice.'}`, 7000); }, 900);
}
// A module can ask for company while something loads: { text } starts it, {} ends it.
document.addEventListener('bao', e => { job = e.detail.text || ''; home.classList.toggle('busy', !!job); if (job) talk(job, 20000); else { bubble.hidden = true; stand(800); } });

document.addEventListener('bao-says', e => { if (home.hidden || mode() !== 'on') return; wake(); feel('love', 4000); move('hop'); talk(e.detail, 6000); });

watch((ops, before) => {
  if (home.hidden || mode() === 'off' || settings().noreact) return;
  const does = (m, ms, motion, text) => { wake(); feel(m, ms); move(motion); stand(ms); if (text && mode() === 'on' && manner() === 'silly') talk(text); };
  for (const { id, patch } of ops) {
    const type = getAny(id)?.type, fresh = !before.get(id);
    if (type === 'day' && patch.rating) return does(patch.rating > 3 ? 'party' : patch.rating < 2 ? 'sad' : patch.rating < 3 ? 'wait' : 'happy', 3500, patch.rating > 3 ? 'hop' : 'peer', pick(RATED[patch.rating]));
    if (type === 'step' && patch.done && !fresh) return does('party', 4000, 'hop');
    if (patch.deleted && ['plan', 'journey', 'note'].includes(type)) return does('shock', 2200, 'peer');
    if (type === 'journey' && patch.done && !fresh) return does('proud', 6000, 'hop');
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
  const tips = useful(), says = h('p', { class: 'bubble', role: 'status' }, tips.length && taps % 2 === 0 ? tips[(taps / 2) % tips.length] : chatter());
  const at = parseFloat(on.style.getPropertyValue('--x')) || 0;
  says.style[at < 50 ? 'left' : 'right'] = `calc(${at < 50 ? at : 100 - at}% + 44px)`;
  taps++; on.append(says); setTimeout(() => says.remove(), 4800);
  if (!calm.matches) on.classList.remove('hop'), void on.offsetWidth, on.classList.add('hop');
});

// Bao only peeks where there's room: if a button or a box is underneath, he tucks down behind the bar.
function crowded() {
  if (home.hidden) return; if (spot) return void perch();
  const floor = innerHeight - (parseFloat(home.style.getPropertyValue('--floor')) || 0), half = phone.matches ? 30 : 38, tall = phone.matches ? 66 : 84;
  const under = [-half, 0, half].some(dx => [6, tall / 2, tall].some(up => document.elementsFromPoint(Math.min(innerWidth - 2, Math.max(1, x + dx)), floor - up).some(e => e.closest('main button, main input, main textarea, main select, main summary, main a, main label'))));
  home.classList.toggle('tuck', under && !job);
}
new MutationObserver(() => requestAnimationFrame(crowded)).observe(document.getElementById('app'), { childList: true, subtree: true });
// Ducks while you scroll or type, so nothing is ever covered for long.
const hush = () => { if (!job) bubble.hidden = true; };
addEventListener('pointerdown', e => { if (!home.contains(e.target)) hush(); }, true);
addEventListener('scroll', () => { hush(); home.classList.add('duck'); clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { home.classList.remove('duck'); crowded(); if (spot && lively()) move('boing'); }, spot ? 320 : 700); }, { passive: true });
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
  if (lively() && !waiting() && Math.random() < 0.45) { if (Math.random() < 0.4 && trick(pick(known()))) return; move(pick(['peer', 'hop', 'wave'])); stand(2200); }
}, 15000);

// A bun from the shelf: it flies over to him, and he eats it. detail: { el: the picture, at: where it was let go, bun: which kind }
document.addEventListener('bao-eats', ({ detail: { el, at, bun, was } }) => {
  wake(); stand(5000); home.classList.remove('tuck', 'duck'); const eat = () => { const ill = mood === 'sick'; el.remove(); feel('happy', 3000); move('munch'); talk(ill ? BETTER : EATEN[bun] || pick(EATEN.any), 4200); grew(learned(was)); }; if (calm.matches) return eat();
  const b = body.getBoundingClientRect(), dx = b.left + b.width / 2 - at.x, dy = b.top + b.height * 0.6 - at.y; el.classList.add('snack'); Object.assign(el.style, { left: `${at.x - 26}px`, top: `${at.y - 22}px` }); document.body.append(el);
  const up = Math.min(-60, dy / 2 - 90); el.animate([{ transform: 'none' }, { transform: `translate(${dx / 2}px, ${up}px) rotate(160deg)`, easing: 'ease-in' }, { transform: `translate(${dx}px, ${dy}px) rotate(340deg) scale(.45)` }], { duration: 720, easing: 'ease-out' }).onfinish = eat;
});

// While you type he concentrates along with you, and for a password he covers his eyes. Wherever he's drawn: in the corner, in the chat, at the door.
const WRITES = 'textarea, [contenteditable], input:not([type]), input[type=text], input[type=search], input[type=email], input[type=password]';
let wrote;
function copy(box, m) { const was = box?.querySelector(':scope > .bao'); if (was && !was.classList.contains(m)) was.replaceWith(bao(m)); }
const places = () => [document.querySelector('main.signin'), document.querySelector('main .chatbao')];
document.addEventListener('input', e => {
  if (!e.target.matches?.(WRITES) || settings().noreact) return; const m = e.target.type === 'password' ? 'shy' : 'focus';
  lastSeen = Date.now(); if (!home.hidden && !carried && !falling && ['happy', 'nap', 'focus', 'shy'].includes(mood)) feel(m, 1700);
  for (const p of places()) copy(p, m);
  clearTimeout(wrote); wrote = setTimeout(() => { for (const p of places()) if (p?.querySelector(':scope > .focus, :scope > .shy')) copy(p, 'happy'); }, 1700);
});
