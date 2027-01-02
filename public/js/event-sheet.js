// The window for one event: what, when, how often and for whom. It sits outside the pages, so a redraw never interrupts it.
// plans.js says what to fill in and does the saving.
import { h, svg, addDays, daysBetween, weekday, fmt, weekStart } from './core.js';
import { TINTS } from './tints.js';
import { bellsFor } from './remind-plan.js';
import { tidyWhen, first, LONGEST, nthName, inWords } from './plan-dates.js';

const SIGNS = { pen: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5' };
export const icon = id => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: SIGNS[id] }));
const later = (time, by = 60) => { const [a, b] = time.split(':').map(Number), m = a * 60 + b + by; return [`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, m >= 1440]; };
const day = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'long' });
let open = null;
document.addEventListener('signed-out', () => open?.close());

// o: { start: the event's fields, title, own: { quiet, goal, tint, count }, who: [ids], at: the day you tapped, fresh, series: true if it repeats,
//      later: whether there are ones before it, goals, people, fixed: who can't be changed, note, save(values, scope), remove(scope) or null, google(values), lastWord }
export function eventSheet(o) {
  open?.close();
  const v = { ...tidyWhen(o.start), title: o.title || '', own: { quiet: false, goal: '', tint: '', topic: '', count: false, bells: [], notes: [], ...o.own }, who: new Set(o.who || []) };
  v.date = o.at; v.last = addDays(o.at, v.days - 1); v.ending = v.stop ? 'on' : v.times ? 'after' : ''; v.custom = v.every > 1 || v.on.length > 1;
  let asking = o.ask ? (o.series ? 'remove' : 'sure') : '', busy = false, error = '';
  const sheet = h('dialog', { class: 'eventsheet', 'aria-label': o.fresh ? 'New event' : 'Event' }), close = () => sheet.close(), before = document.activeElement?.dataset?.k;
  open = { close };
  const when = () => first(tidyWhen({ ...v, days: daysBetween(v.date, v.last) + 1, every: v.custom ? v.every : 1, on: v.custom ? v.on : [], stop: v.ending === 'on' ? v.stop : '', times: v.ending === 'after' ? v.times : 0 }));
  const values = () => ({ title: v.title.trim(), when: when(), own: { ...v.own }, who: [...v.who] });
  const wrong = () => (!v.title.trim() ? 'Give it a name first.' : !v.date || !v.last ? 'Pick the days first.' : v.last < v.date ? 'It ends before it starts.' : daysBetween(v.date, v.last) >= LONGEST ? `That’s longer than ${LONGEST} days, the most one event can take.` : v.time && v.last === v.date && v.end && v.end <= v.time ? 'It ends before it starts.' : v.ending === 'on' && (!v.stop || v.stop < v.date) ? 'Pick a last day after the first one.' : '');
  const go = async fn => { if (busy) return; busy = true; error = ''; draw(); let done = false; try { done = await fn(); } finally { busy = false; } if (done) close(); else if (sheet.open) { error ||= document.getElementById('toast').textContent || 'That didn’t work. Try again in a moment.'; draw(); } };
  const save = scope => go(() => o.save(values(), scope));
  const submit = () => { error = wrong(); if (error) return draw(); if (o.series && o.parts) { asking = 'save'; return draw(); } save('all'); };
  const put = patch => { Object.assign(v, patch); error = ''; draw(); };
  const move = date => { if (!date) return put({ date }); const length = v.last && v.date ? Math.max(0, daysBetween(v.date, v.last)) : 0, old = v.date && weekday(v.date), on = v.on.length > 1 && old !== '' ? [...new Set(v.on.map(d => (d === old ? weekday(date) : d)))] : []; put({ date, last: addDays(date, length), on, ...(v.ending === 'on' && v.stop < date ? { stop: date } : {}) }); };
  const times = on => { if (!on) return put({ time: '', end: '' }); const t = `${String(Math.min(22, Math.max(7, new Date().getHours() + 1))).padStart(2, '0')}:00`; put({ time: t, end: later(t)[0] }); };
  const clock = time => { const gap = v.time && v.end ? (v.end.slice(0, 2) * 60 + +v.end.slice(3)) - (v.time.slice(0, 2) * 60 + +v.time.slice(3)) : 60, [end, over] = time ? later(time, gap > 0 ? gap : 60) : ['', false]; put({ time, end: over && v.last === v.date ? '23:59' : end }); };
  const pickRepeat = r => { const custom = r === 'custom'; put({ custom, repeat: custom ? v.repeat && v.repeat !== 'weekdays' ? v.repeat : 'weekly' : r.replace('-nth', ''), nth: custom ? v.nth : r === 'monthly-nth', every: custom ? v.every : 1, on: custom ? (v.on.length ? v.on : [weekday(v.date)]) : [], ...(r ? {} : { ending: '' }) }); };

  const tick = (label, on, set, about) => { const b = h('input', { type: 'checkbox', k: 'ev' + label, onchange: e => set(e.target.checked) }); b.checked = on; return h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), b); };
  const chip = (label, run, on) => h('button', { type: 'button', k: 'ev' + label, 'aria-pressed': on === undefined ? null : String(on), onclick: run }, label);
  const field = (label, ...kids) => h('div', { class: 'evrow' }, h('span', { class: 'evname', 'aria-hidden': 'true' }, label), h('div', { class: 'evset' }, kids));
  const many = () => daysBetween(v.date, v.last) + 1;

  // When to be reminded: as chosen in Settings, or this event's own times, as many as you like.
  function bells() {
    if (v.own.quiet) return false;
    const fit = bellsFor(v.time), mine = fit.filter(([b]) => v.own.bells.includes(b)), set = l => { v.own.bells = l; draw(); };
    return field('When', mine.map(([b, l]) => h('button', { type: 'button', class: 'taken', k: 'evbell' + b, 'aria-label': `${l}: take away`, onclick: () => set(v.own.bells.filter(x => x !== b)) }, l, h('span', { 'aria-hidden': 'true' }, '×'))),
      h('select', { k: 'evbells', 'aria-label': 'When to remind me', value: '', onchange: e => e.target.value && set([...v.own.bells, e.target.value]) }, h('option', { value: '' }, mine.length ? 'Add another…' : o.usual(when())), fit.filter(([b]) => !v.own.bells.includes(b)).map(([b, l]) => h('option', { value: b }, l))));
  }
  const first0 = () => JSON.stringify(values()), start = { now: '' };
  function notes() {
    const all = o.notes.all(), name = new Map([['new', 'A new note'], ...all.map(n => [n.id, n.name])]), mine = v.own.notes.filter(n => name.has(n));
    return field('Notes', mine.map(n => h('span', { class: 'taken' }, h('button', { type: 'button', k: 'evnote' + n, disabled: n === 'new', onclick: () => { if (first0() !== start.now) { error = 'Save your changes first, then open the note.'; return draw(); } close(); o.notes.open(n); } }, name.get(n)), h('button', { type: 'button', 'aria-label': `Take ${name.get(n)} off this event`, onclick: () => { v.own.notes = v.own.notes.filter(x => x !== n); draw(); } }, '×'))),
      h('select', { k: 'evnotes', 'aria-label': 'Attach a note', value: '', onchange: e => { if (e.target.value) { v.own.notes = [...v.own.notes.filter(x => x !== 'new' || e.target.value !== 'new'), e.target.value]; draw(); } } }, h('option', { value: '' }, mine.length ? 'Another…' : 'Attach a note…'), !v.own.notes.includes('new') && h('option', { value: 'new' }, '+ A new note'), all.filter(n => !v.own.notes.includes(n.id)).slice(0, 200).map(n => h('option', { value: n.id }, n.name))));
  }
  function repeats() {
    const d = v.date || o.at, words = r => inWords(tidyWhen({ date: d, repeat: r, nth: false }));
    const pick = h('select', { k: 'evrepeat', 'aria-label': 'Repeat', value: v.custom ? 'custom' : v.repeat === 'monthly' && v.nth ? 'monthly-nth' : v.repeat, onchange: e => pickRepeat(e.target.value) },
      [['', 'Doesn’t repeat'], ['daily', words('daily')], ['weekdays', words('weekdays')], ['weekly', words('weekly')], ['monthly', words('monthly')], ['monthly-nth', `Every month on ${nthName(d)}`], ['yearly', words('yearly')], ['custom', 'Something else…']].map(([x, l]) => h('option', { value: x }, l)));
    const monday = Array.from({ length: 7 }, (_, i) => (i + weekday(weekStart(d))) % 7), name = (n, style) => fmt(addDays('2024-01-07', n), { weekday: style });
    const number = (k, label, value, most, set) => h('input', { k, type: 'number', inputmode: 'numeric', min: 1, max: most, 'aria-label': label, value: String(value), onchange: e => set(Math.min(most, Math.max(1, Math.round(Number(e.target.value)) || 1))) });
    return [field('Repeat', pick),
      v.custom && field('Every', number('evevery', 'Every how many', v.every, 99, every => put({ every })), h('select', { k: 'evunit', 'aria-label': 'Days, weeks, months or years', value: v.repeat, onchange: e => put({ repeat: e.target.value, on: e.target.value === 'weekly' ? [weekday(d)] : [] }) }, [['daily', 'day'], ['weekly', 'week'], ['monthly', 'month'], ['yearly', 'year']].map(([x, l]) => h('option', { value: x }, v.every > 1 ? l + 's' : l)))),
      v.custom && v.repeat === 'weekly' && field('On', h('div', { class: 'weekdays', role: 'group', 'aria-label': 'On these days' }, monday.map(n => h('button', { type: 'button', k: 'evon' + n, 'aria-label': name(n, 'long'), 'aria-pressed': String(v.on.includes(n)), onclick: () => { const on = v.on.includes(n) ? v.on.filter(x => x !== n) : [...v.on, n]; if (on.length) put({ on }); } }, name(n, 'narrow'))))),
      v.repeat && field('Until', h('select', { k: 'evending', 'aria-label': 'When it stops repeating', value: v.ending, onchange: e => put({ ending: e.target.value, stop: v.stop || addDays(d, 90), times: v.times || 10 }) }, [['', 'It never stops'], ['on', 'A last day'], ['after', 'A number of times']].map(([x, l]) => h('option', { value: x }, l))),
        v.ending === 'on' && h('input', { k: 'evstop', type: 'date', required: true, 'aria-label': 'Last day', min: v.date, value: v.stop, onchange: e => put({ stop: e.target.value }) }), v.ending === 'after' && [number('evtimes', 'How many times', v.times, 999, n => put({ times: n })), h('span', {}, 'times')])];
  }
  function del() { if (!o.series && !o.lastWord) return go(() => o.remove('all')); asking = o.series ? 'remove' : 'sure'; draw(); }
  function which() {
    const del = asking === 'remove', run = scope => (del ? go(() => o.remove(scope)) : save(scope));
    return h('div', { class: 'evask' }, h('h3', {}, del ? 'Delete which ones?' : 'Change which ones?'),
      h('button', { type: 'button', k: 'evone', disabled: busy, onclick: () => run('one') }, `Only ${day(o.at)}`), o.parts && o.later && h('button', { type: 'button', disabled: busy, onclick: () => run('later') }, 'This one and all later ones'), (!del || o.remove) && h('button', { type: 'button', disabled: busy, class: del ? 'danger' : '', onclick: () => run('all') }, del && o.lastWord ? o.lastWord.label : 'All of them'),
      del && o.lastWord && h('p', { class: 'meta' }, o.lastWord.about), h('button', { type: 'button', class: 'quiet', onclick: () => { asking = ''; draw(); } }, 'Back'));
  }
  const sure = () => h('div', { class: 'evask' }, h('h3', {}, o.lastWord.label), h('p', {}, o.lastWord.about), h('button', { type: 'button', k: 'evsure', class: 'danger', disabled: busy, onclick: () => go(() => o.remove('all')) }, o.lastWord.label), h('button', { type: 'button', class: 'quiet', onclick: () => { asking = ''; draw(); } }, 'Keep it'));
  function fields() {
    const title = h('input', { k: 'evtitle', class: 'evtitle', maxlength: 120, 'aria-label': 'What is it?', placeholder: 'What is it?', autocomplete: 'off', value: v.title, oninput: e => { v.title = e.target.value; } }), week = weekStart(v.date || o.at), sat = addDays(week, (6 - weekday(week) + 7) % 7);
    const g = v.date && v.last ? o.google(values()) : '#', about = o.topic(v.own, topic => { v.own.topic = topic; draw(); });
    return [title,
      h('div', { class: 'chips' }, chip('Whole week', () => put({ date: week, last: addDays(week, 6), time: '', end: '' }), v.date === week && many() === 7), chip('Weekend', () => put({ date: sat, last: addDays(sat, 1), time: '', end: '' }), v.date === sat && many() === 2), chip('Birthday', () => put({ repeat: 'yearly', custom: false, nth: false, ending: '', time: '', end: '', last: v.date }), v.repeat === 'yearly' && !v.custom && many() === 1)),
      h('div', { class: 'evbox' }, tick('All day', !v.time, on => times(!on)),
        field('Starts', h('input', { k: 'evdate', type: 'date', required: true, 'aria-label': 'First day', value: v.date, onchange: e => move(e.target.value) }), v.time && h('input', { k: 'evtime', type: 'time', 'aria-label': 'Starts at', value: v.time, onchange: e => clock(e.target.value) })),
        field('Ends', h('input', { k: 'evlast', type: 'date', required: true, 'aria-label': 'Last day', min: v.date, value: v.last, onchange: e => put({ last: e.target.value && e.target.value < v.date ? v.date : e.target.value }) }), v.time && h('input', { k: 'evend', type: 'time', 'aria-label': 'Ends at', value: v.end, onchange: e => put({ end: e.target.value }) })),
        many() > 1 && h('p', { class: 'meta' }, `${many()} days`)),
      h('div', { class: 'evbox' }, repeats()),
      h('div', { class: 'evbox' }, field('Topic', about.pick), field('Colour', h('div', { class: 'evtints', role: 'group', 'aria-label': 'Colour' }, TINTS.map(([t, l]) => [t, t || !about.tint ? l : 'Same as its topic', t || about.tint]).map(([t, l, c]) => h('button', { type: 'button', k: 'evtint' + t, class: `tint-${c || 'none'}${!t && c ? ' follows' : ''}`, 'aria-label': l, title: l, 'aria-pressed': String(v.own.tint === t), onclick: () => { v.own.tint = t; draw(); } })))),
        o.goals.length > 0 && field('Goal', h('select', { k: 'evgoal', 'aria-label': 'Counts toward goal', value: v.own.goal, onchange: e => { v.own.goal = e.target.value; draw(); } }, h('option', { value: '' }, 'No goal'), o.goals.map(x => h('option', { value: x.id }, x.title)))),
        tick('Remind me', !v.own.quiet, on => { v.own.quiet = !on; draw(); }), bells(), o.notes && notes(), tick('Count down to it', !!v.own.count, on => { v.own.count = on; }, 'Shows how many days are left, under your calendar.')),
      o.people.length > 0 && !o.fixed && h('div', { class: 'evbox' }, h('p', { class: 'meta' }, 'Also on the calendar of'), o.people.map(p => { const b = h('input', { type: 'checkbox', k: 'evp' + p.id, onchange: e => { v.who[e.target.checked ? 'add' : 'delete'](p.id); } }); b.checked = v.who.has(p.id); return h('label', { class: 'setting' }, h('span', {}, p.name), b); })),
      o.note && h('p', { class: 'meta' }, o.note),
      h('div', { class: 'row evmore' }, h('a', { class: 'button quiet', href: g, target: '_blank', rel: 'noopener noreferrer', onclick: e => { e.currentTarget.href = o.google(values()); } }, 'Add to Google Calendar'), !o.fresh && h('button', { type: 'button', k: 'evdelete', class: 'danger', onclick: del }, 'Delete'))];
  }
  function draw() {
    const at = document.activeElement, key = sheet.contains(at) && at.dataset.k, top = sheet.querySelector('.evbody')?.scrollTop || 0;
    const body = h('div', { class: 'evbody' }, error && h('p', { class: 'error', role: 'alert' }, error), asking === 'sure' ? sure() : asking ? which() : fields());
    sheet.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); if (!asking) submit(); } }, h('div', { class: 'evtop' }, h('button', { type: 'button', k: 'evcancel', class: 'quiet', onclick: close }, 'Cancel'), h('strong', {}, o.fresh ? 'New event' : 'Event'), !o.fresh && !asking && h('button', { type: 'button', class: 'quiet evdo', k: 'evbin', disabled: busy, 'aria-label': 'Delete this event', title: 'Delete', onclick: del }, icon('bin')), h('button', { class: 'primary', k: 'evsave', disabled: busy || !!asking }, busy ? 'Saving…' : 'Save')), body));
    if (!asking) body.scrollTop = error ? 0 : top;
    const back = key && [...sheet.querySelectorAll('[data-k]')].find(x => x.dataset.k === key); if (back && !back.disabled) back.focus({ preventScroll: true }); else if (asking) sheet.querySelector('.evask button')?.focus(); else if (key) sheet.querySelector('.evtitle')?.focus({ preventScroll: true });
  }
  sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
  sheet.addEventListener('close', () => { sheet.remove(); if (open?.close === close) open = null; if (before) setTimeout(() => [...document.querySelectorAll('[data-k]')].find(x => x.dataset.k === before)?.focus({ preventScroll: true }), 30); });
  start.now = first0(); draw(); document.body.append(sheet); sheet.showModal();
  if (o.fresh) sheet.querySelector('.evtitle').focus(); else sheet.querySelector('[data-k=evcancel]').focus();
}

// After dragging one that repeats: which ones move? Gives 'one', 'later', 'all' or ''.
export const whichOnes = (at, later) => new Promise(say => {
  open?.close(); let said = ''; const box = h('dialog', { class: 'eventsheet askbox', 'aria-label': 'Change which ones?' }), pick = s => () => { said = s; box.close(); }; open = { close: () => box.close() };
  box.append(h('div', { class: 'evask evbody' }, h('h3', {}, 'Change which ones?'), h('button', { onclick: pick('one') }, `Only ${day(at)}`), later && h('button', { onclick: pick('later') }, 'This one and all later ones'), h('button', { onclick: pick('all') }, 'All of them'), h('button', { class: 'quiet', onclick: pick('') }, 'Leave it')));
  box.addEventListener('click', e => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { box.remove(); open = null; say(said); }); document.body.append(box); box.showModal();
});
// Something from Google: to read, not to change.
export function outsideSheet(p) {
  open?.close(); const box = h('dialog', { class: 'eventsheet askbox', 'aria-label': p.title }), last = addDays(p.date, p.days - 1); open = { close: () => box.close() };
  box.append(h('div', { class: 'evask evbody' }, h('h3', {}, p.title), h('p', {}, p.days > 1 ? `${day(p.date)} to ${day(last)}` : day(p.date), p.time && `, ${p.time}${p.end ? `–${p.end}` : ''}`), p.place && h('p', {}, p.place), h('p', { class: 'meta' }, `From ${p.outside}. You can change it in Google.`),
    h('a', { class: 'button', href: `https://calendar.google.com/calendar/r/day/${p.date.replaceAll('-', '/')}`, target: '_blank', rel: 'noopener noreferrer' }, 'Open that day in Google'), h('button', { class: 'quiet', onclick: () => box.close() }, 'Close')));
  box.addEventListener('click', e => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { box.remove(); open = null; }); document.body.append(box); box.showModal();
}
