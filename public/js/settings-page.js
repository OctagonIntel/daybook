// Settings: looks, menu, calendar, modules, privacy, data and account.
import { h, ui, settings, set, allModules, enabled, isOn, moduleName, counting, waiting, exportData, today, toast, requestRender } from './core.js';
import { THEMES, theme, safeOwn, paper, isDark } from './looks.js';
import { heatOf } from './blend.js';
import { reminderSettings } from './reminders.js';
import { user, signOutOthers } from './cloud.js';
import { restoreRow, binPage } from './bin.js';
import { LEVELS } from './modules/rating.js';
import { bao, baoName } from './modules/bao.js';

const save = patch => set('settings', { type: 'settings', ...patch });
const choice = (label, name, options, fallback, about) => { const now = settings()[name] || fallback; return h('div', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('div', { class: 'switch', role: 'group', 'aria-label': label }, options.map(([v, l]) => h('button', { 'aria-pressed': String(now === v), onclick: () => save({ [name]: v }) }, l)))); };
const toggle = (label, on, change, about) => { const b = h('input', { type: 'checkbox', k: 'set' + label, onchange: e => change(e.target.checked) }); b.checked = on; return h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), b); };
const field = (label, name, attrs, about, number) => h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('input', { k: 'set' + name, value: settings()[name] || '', ...attrs, onchange: e => save({ [name]: number ? Number(e.target.value) || 0 : e.target.value.trim() }) }));
const group = (id, title, about, body) => h('details', { class: 'group', open: !!ui.open['set' + id], ontoggle: e => { if (!!ui.open['set' + id] !== e.target.open) { ui.open['set' + id] = e.target.open; } } }, h('summary', {}, h('span', {}, title), h('span', { class: 'meta' }, about)), h('div', { class: 'groupbody' }, body()));

// A tiny calendar in the theme's own colours.
const preview = t => { const p = paper(t, isDark()), heat = heatOf(t, isDark()); return h('span', { class: 'mock', 'aria-hidden': 'true', vars: { ground: p.ground, sheet: p.sheet, act: p.act, press: p.press } }, h('span', {}, [0, 2, 3, 4, 1, 3, 5, 4, 0, 3].map(n => h('i', n ? { vars: { c: heat[n - 1] } } : {}))), h('b')); };
function looks() {
  const now = settings().theme || 'ember', own = theme();
  const color = (label, value, change) => h('label', { class: 'swatch' }, h('input', { type: 'color', k: 'own' + label, value, onchange: e => change(e.target.value) }), h('span', {}, label));
  const mine = patch => save({ theme: 'own', own: { hue: own.hue, tint: own.tint, accent: own.accent, heat: own.heat, ...patch } });
  const hue = h('input', { type: 'range', min: 0, max: 359, k: 'ownhue', value: own.hue, 'aria-label': 'Background colour', onchange: e => mine({ hue: Number(e.target.value), tint: own.tint || 0.018 }) });
  const tint = h('input', { type: 'range', min: 0, max: 50, k: 'owntint', value: Math.round(own.tint * 1000), 'aria-label': 'Background strength', onchange: e => mine({ tint: Number(e.target.value) / 1000 }) });
  return [
    choice('Light or dark', 'mode', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'auto'), h('p', { class: 'meta' }, 'Auto follows your device.'),
    h('div', { class: 'themes' }, [...Object.entries(THEMES), ...(settings().own ? [['own', { ...THEMES.ember, ...safeOwn(settings().own, THEMES.ember), name: 'Your own', about: '' }]] : [])].map(([id, t]) => h('button', { 'aria-pressed': String(now === id), onclick: () => save({ theme: id }) }, preview(t), h('span', { class: 'themename' }, t.name), h('span', { class: 'meta' }, t.about || 'Mixed by you')))),
    choice('Text size', 'size', [['small', 'S'], ['normal', 'M'], ['large', 'L'], ['huge', 'XL']], 'normal'),
    choice('Spacing', 'space', [['tight', 'Tight'], ['normal', 'Normal'], ['airy', 'Airy']], 'normal'),
    choice('Corners', 'corners', [['square', 'Square'], ['normal', 'Soft'], ['round', 'Round']], 'normal'),
    choice('Lettering', 'font', [['plain', 'Plain'], ['rounded', 'Round'], ['serif', 'Book'], ['mono', 'Typed']], 'plain'),
    h('h4', {}, 'Mix your own theme'), h('p', { class: 'meta' }, 'Changing anything here starts a theme of your own. Text stays readable whatever you pick.'),
    h('div', { class: 'mixer' }, h('label', {}, 'Background colour', hue), h('label', {}, 'How strong', tint)),
    h('div', { class: 'swatches' }, color('Buttons', own.accent || '#8a8480', v => mine({ accent: v })), heatOf(own, isDark()).map((c, i, all) => color(settings().words?.[i] || LEVELS[i], c, v => mine({ heat: all.map((x, j) => (j === i ? v : x)) })))),
    Array.isArray(own.heat) && h('button', { class: 'quiet', onclick: () => mine({ heat: THEMES.ember.heat }) }, 'Blend the day colours for me'),
  ];
}
function menu() {
  const list = enabled().filter(m => m.view && !m.corner), ids = list.map(m => m.id), all = allModules().map(m => m.id);
  const move = (i, n) => { const next = [...ids]; [next[i], next[i + n]] = [next[i + n], next[i]]; save({ order: [...next, ...all.filter(x => !next.includes(x))] }); };
  return [h('p', { class: 'meta' }, 'On a phone the first three sit beside Calendar, and the rest are under More.'),
    h('ol', { class: 'list' }, list.map((m, i) => h('li', {}, h('span', { class: 'itemtext' }, moduleName(m)), h('button', { disabled: !i, 'aria-label': `Move ${moduleName(m)} up`, onclick: () => move(i, -1) }, '↑'), h('button', { disabled: i === list.length - 1, 'aria-label': `Move ${moduleName(m)} down`, onclick: () => move(i, 1) }, '↓')))),
    h('label', { class: 'setting' }, h('div', {}, 'Open the app on'), h('select', { k: 'setstart', value: settings().start || 'calendar', onchange: e => save({ start: e.target.value }) }, h('option', { value: 'calendar' }, 'Calendar'), list.map(m => h('option', { value: m.id }, moduleName(m)))))];
}
async function endOthers() {
  ui.ending = true; requestRender();
  try { await signOutOthers(); toast('Your other devices are signed out'); } catch (e) { toast(e.status ? e.message : 'That needs a connection. Try again when you’re online.'); }
  ui.ending = false; requestRender();
}
function download() {
  const a = h('a', { href: URL.createObjectURL(new Blob([exportData()], { type: 'application/json' })), download: `daybook-${today()}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function settingsPage(leave) {
  const s = settings(), off = s.off || {}, words = s.words || [];
  return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Settings')),
    group('looks', 'Look and feel', `${theme().name} theme`, looks),
    group('modules', 'Features', `${enabled().length} of ${allModules().length} switched on`, () => [h('p', { class: 'meta' }, 'Switching one off hides it everywhere. Nothing you saved is deleted, so you can switch it back on.'), allModules().map(m => [
      toggle(moduleName(m), isOn(m), v => save({ off: { ...off, [m.id]: !v } }), m.about),
      m.id === 'shopping' && !off.shopping && toggle('Count kcal and macros', counting(), v => save({ nokcal: !v }), 'Off keeps your kitchen, shopping list and meals, without the numbers.')])]),
    group('words', 'Names and words', 'Make it sound like you', () => [
      field('App name', 'title', { maxlength: 24, placeholder: 'Daybook' }), field('Your dumpling’s name', 'bao', { maxlength: 20, placeholder: 'Bao' }),
      h('h4', {}, 'Words for your days'), h('div', { class: 'wordlist' }, LEVELS.map((l, i) => h('input', { class: `heat${i + 1}`, k: 'word' + i, maxlength: 12, 'aria-label': `Word for ${l}`, placeholder: l, value: words[i] || '', onchange: e => save({ words: LEVELS.map((_, j) => (j === i ? e.target.value.trim() : words[j] || '')) }) })))]),
    group('menu', 'Menu', 'Order, and where the app opens', menu),
    group('calendar', 'Calendar', 'Weeks and what each day shows', () => [
      toggle('Start weeks on Sunday', !!s.sunday, v => save({ sunday: v })), toggle('Show names of plans on each day', !!s.titles, v => save({ titles: v }), 'Off keeps the calendar calm: plans are listed underneath instead.'),
      toggle('Dots for busy days', !s.nodots, v => save({ nodots: !v })), toggle('Ask about sleep', !s.nosleep, v => save({ nosleep: !v }), 'A small button under the day’s rating.'), toggle('Drawings on days', !s.nostickers, v => save({ nostickers: !v })),
      choice('Coming up shows', 'ahead', [['7', '7 days'], ['14', '14 days'], ['30', '30 days']], '14')]),
    group('remind', 'Reminders', 'Pick what may notify you', reminderSettings),
    group('targets', 'Targets', 'What you’re aiming for', () => [h('label', { class: 'setting' }, h('div', {}, h('span', {}, 'Study a week, in hours')), h('input', { k: 'setstudy', type: 'number', min: 0, max: 80, step: 0.5, placeholder: 'None', value: s.studyAim ? s.studyAim / 60 : '', onchange: e => save({ studyAim: Math.round((Number(e.target.value) || 0) * 60) }) })), s.nokcal || off.shopping ? null : field('kcal a day', 'kcal', { type: 'number', min: 0, max: 20000, step: 50, placeholder: 'None' }, '', true), s.nokcal || off.shopping ? null : field('Protein a day, in grams', 'protein', { type: 'number', min: 0, max: 1000, placeholder: 'None' }, '', true), field('Training points a day', 'trainAim', { type: 'number', min: 1, max: 500, placeholder: '10' }, '30 solid minutes is 9 points', true)]),
    group('rewards', `${baoName()} and rewards`, 'Company and celebrations', () => [h('div', { class: 'small-bao' }, bao('happy')), choice(`${baoName()} around the app`, 'pal', [['on', 'Lively'], ['still', 'Quiet'], ['off', 'Away']], 'on', 'Quiet keeps still and only talks when tapped.'), toggle('Celebrate when I finish something', !s.quiet, v => save({ quiet: !v }), 'Off shows a small message instead.')]),
    group('data', 'Data and account', user()?.email || '', () => [
      h('p', { class: 'meta' }, 'Everything is stored in your own Supabase database, with a copy on this device so it works offline.'), h('div', { class: 'row' }, h('button', { onclick: download }, 'Download a copy'), restoreRow()), h('p', { class: 'meta' }, 'The copy is a plain file with everything in it, so keep it somewhere private.'),
      h('details', { open: ui.open.bin, ontoggle: e => { ui.open.bin = e.target.open; } }, h('summary', {}, 'Recently deleted'), binPage()),
      h('p', {}, 'To use another device, open ', h('strong', { class: 'address' }, location.origin + location.pathname), ' there and sign in.'),
      h('div', { class: 'setting' }, h('div', {}, h('span', {}, 'Lost a phone, or used a shared computer?'), h('span', { class: 'meta' }, 'Signs out everywhere but here. They lose access within an hour, and Daybook clears its copy the next time it opens there with a connection.')), h('button', { disabled: !!ui.ending, onclick: endOthers }, 'Sign out others')),
      h('p', {}, h('a', { href: 'privacy.html' }, 'Privacy'), ' · ', h('a', { href: 'terms.html' }, 'Terms of use')),
      h('div', { class: 'row' }, ui.leaving ? [h('p', { class: 'error' }, `${waiting()} unsynced ${waiting() === 1 ? 'change' : 'changes'} on this device will be lost.`), h('button', { class: 'danger', onclick: leave }, 'Sign out anyway'), h('button', { onclick: () => { ui.leaving = false; requestRender(); } }, 'Stay signed in')] : h('button', { onclick: () => { if (waiting()) { ui.leaving = true; requestRender(); } else leave(); } }, 'Sign out'))]));
}
