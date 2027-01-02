// Cycle: periods, phases, symptoms and forecasts. Off until someone switches it on in Settings.
import { register, all, getAny, on, set, put, h, svg, ui, today, addDays, fmt, daysBetween, range, get, weekStart, monthStart, monthEnd, addMonths, toast, settle, requestRender } from '../core.js';
import { model, phaseOn, patterns, worthAsking, trackRecord } from '../cycle-math.js';
import { wipe } from '../safekeeping.js';
import { columns } from './chart.js';
import { reminderSettings } from '../reminders.js';

const FLOW = [[0, 'None'], [1, 'Spotting'], [2, 'Light'], [3, 'Medium'], [4, 'Heavy']];
const FEEL = ['Cramps', 'Headache', 'Backache', 'Bloating', 'Tender breasts', 'Tired', 'Spots', 'Cravings', 'Feeling sick', 'Poor sleep'], MOOD = ['Calm', 'Happy', 'Energetic', 'Irritable', 'Low', 'Anxious'];
const PHASES = { period: ['Period', 'The lining of the womb is shed. Energy is often lowest in the first days.'], follicular: ['Follicular', 'The body gets an egg ready. Many people notice their energy picking up.'], ovulation: ['Ovulation', 'An egg is released around now. Discharge is often clear and stretchy.'], luteal: ['Luteal', 'The body waits to see if it’s pregnant. Changes before a period, like tender breasts or a lower mood, tend to come near the end.'], late: ['Late', 'Your period is later than expected. Stress, illness, travel and pregnancy can all do this, and so can an ordinary long cycle.'] };
const PARTS = { feel: ['Symptoms', true], mood: ['Mood', true], note: ['Notes', true], temp: ['Waking temperature', false], test: ['Ovulation test', false], fluid: ['Discharge', false], sex: ['Sex', false] };
const FLUID = [['dry', 'Dry'], ['sticky', 'Sticky'], ['creamy', 'Creamy'], ['egg', 'Clear and stretchy']];
const prefs = () => get('cycleset') || {}, save = patch => set('cycleset', { type: 'cycleset', ...patch });
const mode = () => prefs().mode || 'all', fertility = () => ['all', 'trying'].includes(mode());
const shows = part => prefs().parts?.[part] ?? PARTS[part][1], words = (k, base) => (Array.isArray(prefs()[k]) ? prefs()[k] : base);
const phaseName = p => prefs().names?.[p] || PHASES[p][0], title = () => prefs().title || 'Cycle';
const short = d => `${Number(d.slice(8))} ${fmt(d, { month: 'short' })}`, days = (n, w = 'day') => `${n} ${w}${n === 1 ? '' : 's'}`, span = (a, b) => (a === b ? short(a) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))} to ${short(b)}` : `${short(a)} to ${short(b)}`);

// Worked out once per change: the calendar asks about every day it draws.
let kept = null;
function now() {
  const list = all('cycle'), p = prefs(), t = today();
  if (kept?.list !== list || kept.p !== p || kept.t !== t || !list.length) kept = { list, p, t, m: model(list, p, t) };
  return kept.m;
}
const at = date => { const x = phaseOn(now(), date); return x && mode() === 'paused' && x.guess ? null : x && !fertility() && x.phase !== 'period' && x.phase !== 'late' ? { ...x, phase: '', fertile: false, peak: false } : x; };
const entry = date => get('cycle:' + date) || {};
const log = (date, patch) => set('cycle:' + date, { type: 'cycle', date, ...patch });

// ---------- logging a day ----------
const chips = (label, options, isOn, pick) => h('div', { class: 'logpart' }, h('h4', {}, label), h('div', { class: 'chips', role: 'group', 'aria-label': label }, options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(isOn(v)), onclick: () => pick(v) }, l))));
function form(date) {
  if (date > today()) { return h('p', { class: 'meta' }, 'You can log this day once it’s here.'); }
  const d = entry(date), one = (k, v) => log(date, { [k]: d[k] === v ? '' : v }), many = k => v => log(date, { [k]: (d[k] || []).includes(v) ? d[k].filter(x => x !== v) : [...(d[k] || []), v] });
  const list = (k, base) => [...new Set([...words(k + 's', base), ...(d[k] || [])])].map(x => [x, x]), f = prefs().f;
  const temp = h('input', { k: 'temp' + date, type: 'number', inputmode: 'decimal', step: 0.01, min: f ? 93 : 34, max: f ? 103 : 39.5, placeholder: f ? '97.70' : '36.50', value: d.temp || '', onchange: () => { if (temp.reportValidity()) { settle(temp); log(date, { temp: temp.value }); } } });
  const note = h('textarea', { k: 'cnote' + date, rows: 2, maxlength: 1000, value: d.note || '', onchange: () => { settle(note); log(date, { note: note.value.trim() }); } });
  return h('div', { class: 'stack cyclelog' },
    chips('Bleeding', FLOW, v => d.flow === v, v => log(date, { flow: d.flow === v ? '' : v })),
    shows('feel') && chips('Symptoms', list('feel', FEEL), v => (d.feel || []).includes(v), many('feel')), shows('mood') && chips('Mood', list('mood', MOOD), v => (d.mood || []).includes(v), many('mood')),
    fertility() && shows('fluid') && chips('Discharge', FLUID, v => d.fluid === v, v => one('fluid', v)), fertility() && shows('test') && chips('Ovulation test', [['yes', 'Positive'], ['no', 'Negative']], v => d.test === v, v => one('test', v)),
    shows('sex') && chips('Sex', [['safe', 'Protected'], ['open', 'Unprotected']], v => d.sex === v, v => one('sex', v)),
    fertility() && shows('temp') && h('label', {}, `Waking temperature, °${f ? 'F' : 'C'}`, temp), shows('note') && h('label', {}, 'Notes', note));
}
function begin(date) { const old = entry(date); log(date, { flow: old.flow >= 2 ? old.flow : 3, start: 'yes' }); toast(`Period started ${date === today() ? 'today' : short(date)}`, () => log(date, { flow: old.flow ?? '', start: old.start || '' })); }

// ---------- the page ----------
// The cycle as a ring, starting at the top. Today is the dot.
function ring(m) {
  const n = m.now, len = Math.max(n.day, n.late ? n.day : daysBetween(n.start, m.ahead[0]?.start || n.due)), R = 84, C = 2 * Math.PI * R, parts = [];
  for (let i = 0; i < len; i++) { const p = at(addDays(n.start, i))?.phase || 'rest'; if (parts.at(-1)?.p === p) parts.at(-1).n++; else parts.push({ p, i, n: 1 }); }
  const turn = ((n.day - 0.5) / len) * 2 * Math.PI - Math.PI / 2, x = at(today());
  return h('div', { class: 'ring' }, svg('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' }, ...parts.map(s => svg('circle', { class: 'ph-' + s.p, cx: 100, cy: 100, r: R, fill: 'none', 'stroke-width': 14, 'stroke-dasharray': `${Math.max(1, (s.n / len) * C - 3)} ${C}`, 'stroke-dashoffset': -(s.i / len) * C, transform: 'rotate(-90 100 100)' })), svg('circle', { class: 'dot', cx: 100 + R * Math.cos(turn), cy: 100 + R * Math.sin(turn), r: 11 })),
    h('div', {}, h('strong', {}, `Day ${n.day}`), h('span', {}, x?.phase ? phaseName(x.phase) : '')));
}
// A month of its own: logged days are filled, expected ones outlined. Tapping picks a day, or paints period days while that's switched on.
function month(date) {
  const first = ui.cyclemonth || monthStart(date), from = weekStart(first), grid = range(from, addDays(weekStart(monthEnd(first)), 6)), go = n => { ui.cyclemonth = addMonths(first, n); requestRender(); }, paint = !!ui.cyclepaint;
  const tap = d => { if (!paint) { ui.cycleday = d; return requestRender(); } if (d > today()) return toast('You can mark days once they’re here.'); const on = entry(d).flow >= 2; log(d, on ? { flow: '', start: '' } : { flow: 3 }); };
  return h('section', { class: 'block cyclecal' + (paint ? ' painting' : '') },
    h('div', { class: 'stepmonth' }, h('button', { class: 'quiet', 'aria-label': 'Previous month', onclick: () => go(-1) }, '‹'), h('h3', {}, fmt(first, { month: 'long', year: 'numeric' })), h('button', { class: 'quiet', 'aria-label': 'Next month', onclick: () => go(1) }, '›'),
      first !== monthStart(today()) && h('button', { class: 'quiet', onclick: () => { ui.cyclemonth = ''; ui.cycleday = ''; requestRender(); } }, 'Today')),
    h('div', { class: 'cyclegrid names', 'aria-hidden': 'true' }, grid.slice(0, 7).map(d => h('span', {}, fmt(d, { weekday: 'narrow' })))),
    h('div', { class: 'cyclegrid' }, grid.map(d => {
      if (d.slice(0, 7) !== first.slice(0, 7)) return h('span');
      const e = entry(d), x = at(d), bled = e.flow >= 2, ov = fertility() && now().ahead.some(a => a.ov === d) && mode() !== 'paused', kind = bled ? 'bled' : x?.phase === 'period' && x.guess ? 'due' : x?.fertile ? 'fertile' : '';
      const extra = e.flow === 1 || (e.feel || []).length || (e.mood || []).length || e.note || e.temp || e.test || e.fluid || e.sex, say = [bled ? 'period' : kind === 'due' ? 'period expected' : ov ? 'ovulation expected' : kind === 'fertile' ? 'fertile day' : '', extra && 'something logged'].filter(Boolean).join(', ');
      return h('button', { class: [kind, ov && 'ov', d === today() && 'now'].filter(Boolean).join(' '), k: 'cd' + d, 'aria-pressed': String(paint ? bled : d === date), 'aria-label': fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }) + (say ? `, ${say}` : ''), onclick: () => tap(d) }, h('span', {}, String(Number(d.slice(8)))), extra && h('i'));
    })),
    h('div', { class: 'cyclekey' }, h('span', { class: 'bled' }, phaseName('period')), mode() !== 'paused' && h('span', { class: 'due' }, 'Expected'), fertility() && mode() !== 'paused' && [h('span', { class: 'fertile' }, 'Fertile'), h('span', { class: 'ov' }, phaseName('ovulation'))]),
    h('div', { class: 'row' }, h('button', { class: paint ? 'primary' : '', 'aria-pressed': String(paint), onclick: () => { ui.cyclepaint = !paint; requestRender(); } }, paint ? 'Done' : 'Mark period days'), paint && h('span', { class: 'meta' }, 'Tap each day you bled. Tap again to undo. Go back a few months if you remember them.')));
}
// Says openly how much it has to go on, and how close it would have been so far.
function learning(m) {
  const n = Math.min(6, m.usual.n), r = trackRecord(m, prefs()), wide = m.usual.spread > 4.5;
  return h('section', { class: 'learning' }, h('div', { class: 'steps', role: 'img', 'aria-label': `${n} of 6 cycles learned` }, [0, 1, 2, 3, 4, 5].map(i => h('i', { class: i < n ? 'on' : '' }))),
    h('p', {}, h('strong', {}, n === 0 ? 'Just getting to know you. ' : n < 6 ? `Learning your rhythm: ${n} of 6 cycles. ` : 'It knows your rhythm. '), n < 6 ? 'The more periods you log, the closer the forecasts get.' : 'It keeps adjusting with every period you log.'),
    (r.n >= 2 || wide) && h('p', { class: 'meta' }, [r.n >= 2 && `For your last ${r.n} periods it would have been ${r.off < 0.5 ? 'right to the day' : `off by about ${days(Math.round(r.off))}`}.`, wide && 'Your cycles vary quite a bit, so expect a wider range.'].filter(Boolean).join(' ')));
}
const sureness = m => { const n = m.usual.n; return m.now.seen ? `Based on ovulation around ${short(m.now.seen.date)}, from your ${{ temp: 'temperatures', test: 'test', fluid: 'discharge' }[m.now.seen.how]}.` : n ? `Based on your last ${n === 1 ? 'cycle' : `${n} cycles`}.` : 'A first guess from typical cycles.'; };
function status(m) {
  const n = m.now, a = m.ahead[0], x = at(today());
  if (mode() === 'paused') return h('p', {}, 'Forecasts are paused. You can still log anything you like.');
  if (n.stop) return h('p', {}, `Your last period started ${short(n.start)}. That’s too long ago to guess the next one, so forecasts start again when you log it.`);
  return h('div', { class: 'cyclesay' }, n.late ? h('p', { class: 'big' }, `${days(n.late)} later than expected`) : h('p', { class: 'big' }, a.start === today() ? 'Period expected today' : `Period expected in ${days(daysBetween(today(), a.start))}`),
    h('p', {}, n.late ? 'It could still come any day.' : `Most likely ${span(a.lo, a.hi)}.`),
    fertility() && !n.late && a.ov >= addDays(today(), -1) && h('p', {}, x?.fertile ? `${x.peak ? 'Most fertile days now' : 'Fertile days now'}, until about ${short(a.ov)}.` : a.fertile[0] > today() ? `Fertile days around ${span(...a.fertile)}.` : ''), h('p', { class: 'meta' }, sureness(m)),
    fertility() && h('p', { class: 'meta' }, 'These are estimates. Please don’t use them as birth control.'));
}
function addPast(first) {
  const from = h('input', { k: 'pfrom', type: 'date', required: true, max: today() }), to = h('input', { k: 'pto', type: 'date', max: today() });
  return h('form', { class: 'stack', onsubmit: e => {
    e.preventDefault();
    const a = from.value, b = to.value || a;
    if (b < a || daysBetween(a, b) > 20) return toast(b < a ? 'The last day is before the first.' : 'That’s longer than 20 days. Check the dates.');
    const list = range(a, b), old = list.map(d => ({ id: 'cycle:' + d, patch: { flow: entry(d).flow ?? '', start: entry(d).start || '' } }));
    settle(from, to); from.value = ''; to.value = '';
    put(...list.map((d, i) => ({ id: 'cycle:' + d, patch: { type: 'cycle', date: d, flow: entry(d).flow >= 2 ? entry(d).flow : 3, ...(i ? {} : { start: 'yes' }) } })));
    toast('Period added', () => put(...old));
  } }, h('div', { class: 'row' }, h('label', {}, 'First day', from), h('label', {}, first ? 'Last day, if it’s over' : 'Last day', to)), h('div', { class: 'row' }, h('button', { class: first ? 'primary' : '' }, 'Add period')));
}
function history(m) {
  const list = m.cycles.slice(-12), avg = Math.round(m.usual.length);
  return h('section', { class: 'block' }, h('h3', {}, 'Past cycles'),
    list.length > 1 && columns({ id: 'cyc', aim: { n: avg, text: `Usual ${avg}` }, summary: 'Length of each cycle in days.', items: list.map(c => ({ key: c.start, tick: short(c.start), n: c.cycle, kind: c.skip ? '' : 'met', say: `From ${short(c.start)}: ${days(c.cycle)}, period ${days(c.length)}${c.skip ? ', not counted' : ''}` })) }),
    h('p', { class: 'meta' }, 'Tap one to leave it out of the forecast, or to say it wasn’t a period.'), h('ul', { class: 'list pastcycles' }, [...m.periods].reverse().slice(0, ui.open.cycles ? 60 : 4).map(p => { const c = m.cycles.find(x => x.start === p.start); const open = ui.cycleopen === p.start; return h('li', { class: open ? 'opened' : '' }, h('button', { class: 'itemtext', k: 'cy' + p.start, 'aria-expanded': String(open), onclick: () => { ui.cycleopen = open ? '' : p.start; requestRender(); } }, h('span', {}, h('span', { class: 'title' }, `${short(p.start)} ${p.start.slice(0, 4)}`), h('span', { class: 'meta' }, c ? `${days(c.cycle)}, period ${days(c.length)}${c.seen && fertility() ? `, ovulation about ${short(c.seen.date)}` : ''}` : 'This cycle'))), open && c && h('button', { class: 'quiet', 'aria-pressed': String(c.skip), onclick: () => log(p.start, { skip: !c.skip }) }, c.skip ? 'Count it' : 'Don’t count'), open && h('button', { class: 'quiet', 'aria-label': `${short(p.start)} wasn’t a period`, onclick: () => { const was = entry(p.start).start || ''; log(p.start, { start: 'no' }); toast('Kept as bleeding between periods', () => log(p.start, { start: was })); } }, 'Not a period')); })),
    m.periods.length > 4 && h('button', { class: 'quiet', onclick: () => { ui.open.cycles = !ui.open.cycles; requestRender(); } }, ui.open.cycles ? 'Show fewer' : `Show all ${m.periods.length}`), h('details', { open: !!ui.open.addpast, ontoggle: e => { ui.open.addpast = e.target.open; } }, h('summary', {}, 'Add an earlier period'), addPast()));
}
const tick = (label, on, change, about) => { const b = h('input', { type: 'checkbox', k: 'cyc' + label, onchange: e => change(e.target.checked) }); b.checked = on; return h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), b); };
function editWords(label, key, base) {
  const list = words(key, base), add = h('input', { k: 'add' + key, maxlength: 30, placeholder: 'Add your own', 'aria-label': `Add to ${label}` });
  return h('div', { class: 'logpart' }, h('h4', {}, label), h('div', { class: 'chips' }, list.map(x => h('button', { 'aria-label': `Remove ${x}`, onclick: () => save({ [key]: list.filter(y => y !== x) }) }, `${x} ×`))),
    h('form', { class: 'row', onsubmit: e => { e.preventDefault(); const v = add.value.trim().replaceAll('|', ' '); settle(add); add.value = ''; if (v && !list.some(x => x.toLowerCase() === v.toLowerCase())) save({ [key]: [...list, v] }); } }, add, h('button', {}, 'Add')));
}
function eraseAll() {
  const ids = [...all('cycle').map(r => r.id), 'cycleset'].filter(getAny);
  ui.erasing = false; put(...wipe(ids, getAny).map(o => ({ ...o, patch: { ...o.patch, deleted: true } }))); toast('Your cycle entries are erased');
}
function customise() {
  const p = prefs(), number = (label, k, min, max, about, ph) => h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), h('span', { class: 'meta' }, about)), h('input', { k: 'cyc' + k, type: 'number', min, max, placeholder: ph, value: p[k] || '', onchange: e => { if (e.target.reportValidity()) save({ [k]: Number(e.target.value) || '' }); } }));
  const text = (label, get, put, ph, about) => h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('input', { k: 'cyct' + label, maxlength: 40, placeholder: ph, value: get || '', onchange: e => put(e.target.value.trim()) }));
  const choose = (label, k, options, base, about) => h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('select', { k: 'cycs' + k, value: p[k] || base, onchange: e => save({ [k]: e.target.value }) }, options.map(([v, l]) => h('option', { value: v }, l))));
  return h('details', { class: 'block', open: !!ui.open.cycleset, ontoggle: e => { ui.open.cycleset = e.target.open; } }, h('summary', {}, 'Make it yours'), h('div', { class: 'stack' },
    choose('What to show', 'mode', [['all', 'Periods and all phases'], ['trying', 'Trying for a baby'], ['periods', 'Periods only'], ['paused', 'Pause forecasts']], 'all', 'Periods only suits hormonal birth control. Pause suits pregnancy, or the months after one.'),
    choose('On the calendar', 'marks', [['all', fertility() ? 'Periods and fertile days' : 'Logged and expected periods'], ['logged', 'Logged periods only'], ['none', 'Nothing']], 'all'),
    h('h4', {}, 'What you log'), Object.entries(PARTS).filter(([k]) => fertility() || !['temp', 'test', 'fluid'].includes(k)).map(([k, [l]]) => tick(l, shows(k), v => save({ parts: { ...(p.parts || {}), [k]: v } }), { temp: 'Taken before getting up. Makes forecasts closer.', test: 'Makes forecasts closer.' }[k])), fertility() && shows('temp') && tick('Use Fahrenheit', !!p.f, v => save({ f: v })),
    shows('feel') && editWords('Your symptoms', 'feels', FEEL), shows('mood') && editWords('Your moods', 'moods', MOOD),
    h('h4', {}, 'Your usual numbers'), number('Cycle length', 'length', 15, 90, 'First day to first day. Used until you’ve logged a few.', '29'), number('Period length', 'bleed', 1, 15, 'In days.', '5'), fertility() && number('Ovulation to next period', 'after', 7, 19, 'Leave empty to work it out from what you log.', String(Math.round(now().after))),
    h('h4', {}, 'Names'), text('This page', p.title, v => save({ title: v }), 'Cycle', 'Shown in the menu, so pick something private if you like.'), fertility() && Object.keys(PHASES).filter(k => k !== 'late').map(k => text(PHASES[k][0], p.names?.[k], v => save({ names: { ...(p.names || {}), [k]: v } }), PHASES[k][0])),
    text('Reminder wording', p.say, v => save({ say: v }), 'A heads-up for the days ahead', 'Shows on a locked screen, so it doesn’t mention periods unless you write that.'),
    h('h4', {}, 'Reminders'), reminderSettings(['cycle', ...(fertility() ? ['fertile'] : [])]),
    h('h4', {}, 'Privacy'), h('p', { class: 'meta' }, 'This is stored with the rest of your Little Dumpling. ', h('a', { href: 'privacy.html' }, 'What is stored, and who can see it')),
    ui.erasing ? h('div', { class: 'row' }, h('p', {}, 'Erase every cycle entry for good? This can’t be undone.'), h('button', { class: 'danger', onclick: eraseAll }, 'Erase for good'), h('button', { onclick: () => { ui.erasing = false; requestRender(); } }, 'Keep them')) : h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => { ui.erasing = true; requestRender(); } }, 'Erase all cycle entries'))));
}
function view() {
  const m = now(), list = all('cycle'), date = ui.cycleday || today(), bar = h('div', { class: 'bar' }, h('h2', {}, title()));
  if (!m.periods.length) return h('div', { class: 'page cycle' }, bar, h('section', {}, h('h3', {}, 'When did your last period start?'), h('p', { class: 'meta' }, 'That’s enough for a first forecast. Add a few earlier ones if you remember them, and it gets closer.'), addPast(true)), month(date), h('section', { class: 'block' }, h('h3', {}, date === today() ? 'Today' : fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })), form(date)), customise());
  const x = at(today()), likely = patterns(m, list), ask = mode() === 'paused' ? [] : worthAsking(m), bleeding = x?.phase === 'period' && !x.guess;
  return h('div', { class: 'page cycle' }, bar,
    h('section', { class: 'cyclenow' }, ring(m), h('div', {}, status(m), !bleeding && m.now.day > 10 && h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => begin(today()) }, 'Period started today')))),
    month(date),
    !ui.cyclepaint && h('section', { class: 'block' }, h('h3', {}, date === today() ? 'Today' : fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })), at(date)?.phase && h('p', { class: 'meta' }, `${date > today() ? 'Expected: ' : ''}${phaseName(at(date).phase)}, day ${at(date).day}`), form(date)),
    x?.phase && h('p', { class: 'phasetip' }, h('strong', {}, `${phaseName(x.phase)}. `), PHASES[x.phase][1]),
    mode() !== 'paused' && learning(m),
    mode() !== 'paused' && m.ahead.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Coming up'), h('ul', { class: 'list ahead' }, m.ahead.slice(0, 4).map((a, i) => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, `Period about ${fmt(a.start, { weekday: 'short', day: 'numeric', month: 'short' })}`), h('span', { class: 'meta' }, [`between ${short(a.lo)} and ${short(a.hi)}`, fertility() && a.ov >= today() && `fertile ${span(...a.fertile)}, ovulation about ${short(a.ov)}`].filter(Boolean).join(' · ')))))))),
    likely.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Your patterns'), h('ul', { class: 'list' }, likely.map(t => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, t.text), h('span', { class: 'meta' }, `In ${t.n} of your last ${t.of} cycles`))))))),
    ask.length > 0 && h('section', { class: 'block' }, h('h3', {}, 'Worth asking a doctor about'), ask.map(t => h('p', {}, t)), h('p', { class: 'meta' }, 'Often there’s a simple reason. See a doctor sooner if bleeding is very heavy, pain stops you doing things, or you might be pregnant.')),
    history(m), customise());
}

const real = date => { const x = phaseOn(now(), date); return x && !x.guess ? x : null; };
register({
  id: 'cycle', name: 'Cycle', label: title, about: 'Periods, phases and symptoms, with forecasts. Off unless you switch it on.', optional: true, view,
  signals: [{ id: 'cycle.period', label: 'Period days', insight: 'Period days', watchOnly: true, count: d => (real(d)?.phase === 'period' ? 1 : 0) }, { id: 'cycle.before', label: 'Days before a period', insight: 'The five days before your period', watchOnly: true, count: d => { const x = real(d); return x && x.phase !== 'period' && x.left > 0 && x.left <= 5 ? 1 : 0; } }],
  actions: { 'cycle.ahead': () => { const m = now(), ok = mode() !== 'paused' && !m.now?.late; return { say: prefs().say, period: ok ? m.ahead.slice(0, 2).map(a => a.start) : [], fertile: ok && fertility() ? m.ahead.slice(0, 2).map(a => a.fertile[0]) : [] }; }, 'cycle.fertility': () => fertility() },
  strip: date => {
    const show = prefs().marks || 'all', x = show !== 'none' && at(date);
    if (!x || (show === 'logged' && x.guess)) return null;
    return x.phase === 'period' ? { kind: x.guess ? 'soon' : 'flow', say: x.guess ? `${phaseName('period')} expected` : phaseName('period') } : x.fertile && date >= today() ? { kind: 'fertile', say: 'Fertile days' } : null;
  },
  brief: date => { const x = at(date); return x?.phase ? `${phaseName(x.phase)}, day ${x.day}` : on('cycle', date).length ? 'Logged' : 'Log the day'; },
  day: form,
  report(span) {
    const m = now(), c = m.cycles.filter(x => x.next >= span[0] && !x.skip);
    if (!c.length) return null;
    const len = c.map(x => x.cycle), likely = patterns(m, all('cycle'));
    return { line: c.length > 1 ? `${c.length} cycles, from ${Math.min(...len)} to ${Math.max(...len)} days.` : `One full cycle, ${len[0]} days.`, facts: [`Periods last about ${days(m.bleed)}.`, ...likely.slice(0, 2).map(t => `${t.text}, in ${t.n} of ${t.of} cycles.`)] };
  },
});
