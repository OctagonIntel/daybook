// Looking back: a day from a while ago on the calendar, and the whole year told as a little story.
import { register, all, get, h, svg, ui, settings, today, addDays, range, fmt, weekday, daysBetween, act, can, toast, requestRender } from '../core.js';
import { sameDay } from '../dates.js';
import { bao, baoName, sticker } from './bao.js';
import { baoArt, asText } from '../bao-art.js';
import { ratingOf, levelName, stickerOn } from './rating.js';
import { journeys } from './journeys.js';
import { pointsOn } from './training.js';
import { length } from './study-clock.js';
import { theme, paper, isDark } from '../looks.js';
import { heatOf } from '../blend.js';

const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`, mean = l => l.reduce((t, x) => t + x, 0) / l.length;
const ticked = () => all('done').filter(d => d.on).map(d => ({ date: d.id.split(':').at(-1), plan: d.id.slice(5, d.id.lastIndexOf(':')) }));
const stepsDone = () => (act('goals.steps') || []).filter(s => s.done);

// ---------- on this day ----------
const AGO = [[12, 'A year ago today'], [6, 'Six months ago today'], [3, 'Three months ago today'], [1, 'A month ago today']];
function dayOf(date) {
  const day = get('day:' + date) || {}, stuck = stickerOn(date);
  return {
    date, rating: day.rating || 0, note: day.note || '', drawings: [...new Set([...(stuck ? [stuck] : []), ...all('drawing').filter(d => d.date === date)])].slice(0, 3),
    did: [...ticked().filter(t => t.date === date).map(t => get(t.plan)?.title), ...stepsDone().filter(s => s.done === date).map(s => s.title)].filter(Boolean),
  };
}
const CLOSED = 'daybook-memory';
const closed = () => { try { return localStorage.getItem(CLOSED) === today(); } catch { return false; } };
function memory() {
  const days = [...AGO.map(([n, say]) => [sameDay(today(), -n), say]), [addDays(today(), -7), 'A week ago today']];
  // A week is only worth it when you wrote or drew something; longer ago, anything you left behind counts.
  for (const [date, say] of days) { const m = date && dayOf(date); if (m && (m.note || m.drawings.length || (!say.startsWith('A week') && (m.rating || m.did.length)))) return { ...m, say }; }
  return null;
}
// What has happened between then and now, so it shows how far you've come.
function since(date) {
  const plans = ticked().filter(t => t.date > date && t.date <= today()).length, steps = stepsDone().filter(s => s.done > date).length;
  return [steps > 0 && plural(steps, 'goal step'), plans > 0 && `${plural(plans, 'plan')} ticked`].filter(Boolean).join(' and ');
}
function card() {
  if (ui.date !== today() || closed()) return null;
  const m = memory();
  if (!m) return null;
  const more = since(m.date), open = () => { ui.date = m.date; ui.month = m.date.slice(0, 8) + '01'; ui.edit = null; requestRender(); scrollTo(0, 0); };
  return h('section', { class: 'memory' },
    h('div', { class: 'bar' }, h('h3', {}, m.say), h('button', { class: 'quiet', 'aria-label': 'Hide until tomorrow', onclick: () => { try { localStorage.setItem(CLOSED, today()); } catch { /* blocked */ } requestRender(); } }, '×')),
    h('div', { class: 'memorybody' },
      m.drawings.map((d, i) => h('figure', { class: 'polaroid', vars: { tilt: `${[-3, 2, -1][i]}deg` } }, sticker(d), h('figcaption', {}, d.name))),
      h('div', { class: 'memorytext' }, m.rating > 0 && h('span', { class: `tagged heat${m.rating}` }, levelName(m.rating)), m.note && h('blockquote', {}, m.note.length > 220 ? m.note.slice(0, 219) + '…' : m.note), m.did.length > 0 && h('p', {}, `You did: ${m.did.slice(0, 3).join(', ')}${m.did.length > 3 ? ` and ${m.did.length - 3} more` : ''}.`), more && h('p', { class: 'meta' }, `Since then: ${more}.`))),
    h('button', { class: 'quiet', onclick: open }, 'Open that day'));
}

// ---------- your year ----------
function gather(year) {
  const end = today() < `${year}-12-31` ? today() : `${year}-12-31`, days = today() < `${year}-01-01` ? [] : range(`${year}-01-01`, end), inYear = d => String(d || '').startsWith(year), rated = days.filter(ratingOf);
  const by = (key, name) => { const m = new Map(); for (const d of rated) { const k = key(d); m.set(k, [...(m.get(k) || []), d]); } return [...m].filter(([, l]) => l.length >= 3).map(([k, l]) => ({ k, name: name(l[0]), avg: mean(l.map(ratingOf)), n: l.length })).sort((a, b) => b.avg - a.avg); };
  const study = all('study').filter(s => inYear(s.date)), meals = all('meal').filter(m => m.made && m.title && inYear(m.date)), top = new Map();
  for (const m of meals) { const k = m.title.toLowerCase().trim(); top.set(k, { title: m.title, n: (top.get(k)?.n || 0) + 1 }); }
  const noted = days.filter(d => get('day:' + d)?.note), quotes = noted.filter(d => ratingOf(d) >= 4).sort((a, b) => ratingOf(b) - ratingOf(a) || b.localeCompare(a));
  let run = 0, streak = 0; for (const d of days) { run = ratingOf(d) ? run + 1 : 0; streak = Math.max(streak, run); }
  return {
    year, over: end.endsWith('12-31'), rated, average: rated.length ? mean(rated.map(ratingOf)) : 0, great: rated.filter(d => ratingOf(d) >= 4).length, streak, months: by(d => d.slice(0, 7), d => fmt(d, { month: 'long' })), weekdays: by(weekday, d => fmt(d, { weekday: 'long' })), noted, quote: quotes[0],
    plans: ticked().filter(t => inYear(t.date)).length, steps: stepsDone().filter(s => inYear(s.done)).length, goals: journeys().filter(g => inYear(g.done)), study: study.reduce((t, s) => t + (s.minutes || 0), 0), sessions: study.length,
    workouts: days.filter(d => pointsOn(d) > 0).length, points: days.reduce((t, d) => t + pointsOn(d), 0), meals: meals.length, dish: [...top.values()].sort((a, b) => b.n - a.n)[0], drawings: all('drawing').filter(d => inYear(d.date)),
  };
}
const colours = year => h('div', { class: 'yeargrid', role: 'img', 'aria-label': 'Every day of the year in its colour' }, Array.from({ length: 12 }, (_, m) => h('div', {}, h('span', {}, fmt(`${year}-${String(m + 1).padStart(2, '0')}-01`, { month: 'narrow' })), Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, d) => { const r = ratingOf(`${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`); return h('i', r ? { vars: { c: `var(--h${r})` } } : {}); }))));
const big = (n, label) => h('div', { class: 'bignum' }, h('strong', {}, typeof n === 'number' ? n.toLocaleString() : n), h('span', {}, label));

// Only pages that have something to say.
function pages(y) {
  const name = baoName(), fresh = y.rated.length + y.plans + y.steps + y.sessions + y.meals + y.workouts + y.drawings.length;
  return [
    { tone: 2, mood: 'party', title: y.over ? `Your ${y.year}` : `${y.year} so far`, body: [h('p', {}, fresh ? `${name} kept notes. Here’s how it went.` : 'A brand new year, still in its wrapper.')] },
    y.rated.length > 0 && { tone: 0, title: 'In colour', body: [colours(y.year), h('p', {}, `${plural(y.rated.length, 'day')} rated, averaging ${y.average.toFixed(1)} out of 5.${y.great ? ` ${y.great} ${y.great === 1 ? 'was' : 'were'} ${levelName(4).toLowerCase()} or better.` : ''}`)] },
    y.months.length > 1 && { tone: 5, mood: 'love', title: `${y.months[0].name} was your month`, body: [big(y.months[0].avg.toFixed(1), 'out of 5 on average'), h('p', {}, y.weekdays.length > 1 ? `And ${y.weekdays[0].name}s were your best days of the week.` : 'More like that one, please.')] },
    y.quote && { tone: 4, mood: 'happy', title: 'In your own words', body: [h('blockquote', {}, get('day:' + y.quote).note.slice(0, 260)), h('p', {}, `${fmt(y.quote, { day: 'numeric', month: 'long' })}, a ${levelName(ratingOf(y.quote)).toLowerCase()} day${y.noted.length > 1 ? `. One of ${y.noted.length} notes you wrote` : ''}.`)] },
    y.plans + y.steps > 0 && { tone: 3, mood: 'party', title: 'You got things done', body: [h('div', { class: 'bignums' }, y.plans > 0 && big(y.plans, y.plans === 1 ? 'plan ticked' : 'plans ticked'), y.steps > 0 && big(y.steps, y.steps === 1 ? 'goal step' : 'goal steps')), y.goals.length > 0 && h('p', {}, `And finished for good: ${y.goals.map(g => g.title).join(', ')}.`)] },
    y.sessions > 0 && { tone: 2, hold: 'study', title: 'Head in the books', body: [big(length(Math.round(y.study)), `over ${plural(y.sessions, 'session')}`), h('p', {}, `${name} turned the pages.`)] },
    y.workouts > 0 && { tone: 4, hold: 'training', title: 'You moved', body: [big(y.workouts, y.workouts === 1 ? 'active day' : 'active days'), h('p', {}, `${Math.round(y.points).toLocaleString()} points. ${name} did one squat.`)] },
    y.meals > 2 && { tone: 5, hold: 'meals', title: 'You ate well', body: [big(y.meals, 'planned meals eaten'), y.dish?.n > 1 && h('p', {}, `Most loved: ${y.dish.title}, ${y.dish.n} times.`)] },
    y.drawings.length > 0 && { tone: 0, title: 'You made things', body: [h('div', { class: 'gallery' }, y.drawings.slice(-6).map((d, i) => h('figure', { class: 'polaroid', vars: { tilt: `${[-3, 2, -1, 3, -2, 1][i]}deg` } }, sticker(d), h('figcaption', {}, d.name)))), y.drawings.length > 6 && h('p', {}, `And ${y.drawings.length - 6} more.`)] },
    { tone: 1, mood: 'love', title: y.over ? 'That was your year' : 'And it isn’t over', body: [h('p', {}, y.rated.length > 1 ? 'Every one of those days, you were there for. That’s the whole trick.' : 'Rate a day, tick a plan, draw a potato. It all ends up in here.')], last: true },
  ].filter(Boolean);
}
function play(year) {
  const y = gather(String(year)), list = pages(y);
  let i = 0;
  const box = h('dialog', { class: 'story', 'aria-label': `Your ${year}`, onclose: () => { box.remove(); requestRender(); }, onkeydown: e => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n) { e.preventDefault(); go(n); } } });
  const go = n => { if (i + n < 0) return; if (i + n >= list.length) return box.close(); i += n; draw(); };
  const draw = () => {
    const p = list[i];
    box.style.setProperty('--tone', p.tone ? `var(--h${p.tone})` : 'var(--sheet)'); box.style.setProperty('--ontone', p.tone ? `var(--on${p.tone})` : 'var(--ink)');
    box.replaceChildren(h('div', { class: 'storybar', 'aria-hidden': 'true' }, list.map((_, n) => h('i', { class: n <= i ? 'seen' : '' }))), h('button', { class: 'quiet storyclose', 'aria-label': 'Close', onclick: () => box.close() }, '×'),
      h('div', { class: 'storypage', role: 'group', 'aria-live': 'polite', onclick: e => { if (!e.target.closest('button')) go(e.clientX < innerWidth * 0.3 ? -1 : 1); } }, (p.mood || p.hold) && can('bao.on') && bao(p.mood || 'happy', null, '', p.hold), h('h2', {}, p.title), p.body, p.last && y.rated.length > 0 && h('button', { onclick: () => poster(y).catch(() => toast('The picture couldn’t be made on this device')) }, 'Save as a picture')),
      h('div', { class: 'storynav' }, h('button', { disabled: !i, onclick: () => go(-1) }, 'Back'), h('button', { autofocus: true, onclick: () => go(1) }, i === list.length - 1 ? 'Done' : 'Next')));
    box.querySelector('.storynav button:last-child').focus({ preventScroll: true });
  };
  draw(); document.body.append(box); box.showModal();
}
// One tall picture to keep or print. Made here on the device; nothing is uploaded.
async function poster(y) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), t = theme(), heat = heatOf(t, isDark()), p = paper(t, isDark()), W = 1080, H = 1500, font = getComputedStyle(document.documentElement).fontFamily;
  c.width = W; c.height = H;
  const text = (s, px, yy, size, weight = 400, color = p.ink, align = 'left') => { x.font = `${weight} ${size}px ${font}`; x.fillStyle = color; x.textAlign = align; x.fillText(s, px, yy); };
  x.fillStyle = p.ground; x.fillRect(0, 0, W, H);
  text(y.over ? `My ${y.year}` : `${y.year} so far`, 80, 170, 84, 700);
  text(`${plural(y.rated.length, 'day')}, ${y.average.toFixed(1)} out of 5`, 80, 226, 32, 400, p.soft);
  const size = 22, step = 27, top = 300;
  for (let m = 0; m < 12; m++) {
    const first = `${y.year}-${String(m + 1).padStart(2, '0')}-`, yy = top + m * 62;
    text(fmt(first + '01', { month: 'short' }), 80, yy + 21, 24, 500, p.soft);
    for (let d = 1; d <= new Date(y.year, m + 1, 0).getDate(); d++) { const r = ratingOf(first + String(d).padStart(2, '0')); x.fillStyle = r ? heat[r - 1] : p.press; x.beginPath(); x.roundRect(156 + (d - 1) * step, yy, size, size, 7); x.fill(); }
  }
  const facts = [[y.plans, 'plans ticked'], [y.steps, 'goal steps'], [y.workouts, 'active days'], [Math.round(y.study / 60), 'hours studied'], [y.meals, 'meals cooked'], [y.drawings.length, 'drawings']].filter(([n]) => n).slice(0, 4);
  facts.forEach(([n, l], i) => { const px = 80 + (i % 2) * 300, yy = 1170 + Math.floor(i / 2) * 140; text(n.toLocaleString(), px, yy, 64, 700); text(l, px, yy + 40, 28, 400, p.soft); });
  const pic = new Image(); pic.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="456" viewBox="0 -14 100 114">${asText(baoArt({ mood: 'party' }))}</svg>`);
  await pic.decode(); x.drawImage(pic, 660, 1040, 340, 388);
  const file = await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('empty'))), 'image/png')), a = h('a', { href: URL.createObjectURL(file), download: `my-${y.year}.png` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Saved with your downloads');
}

register({
  id: 'memories', name: 'Memories and your year', about: 'A day from a while ago on the calendar, and your year told as a story.',
  actions: { 'memory.card': card, 'year.play': y => { play(y || today().slice(0, 4)); return true; } },
});
