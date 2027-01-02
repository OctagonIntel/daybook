// Settings: a front page with a card for each subject, and a page behind every card. The account has its own file, account.js.
import { h, ui, settings, set, allModules, enabled, isOn, moduleName, counting, svg, requestRender } from './core.js';
import { THEMES, theme, safeOwn, paper, isDark } from './looks.js';
import { heatOf } from './blend.js';
import { arrange } from './drag.js';
import { topicsCard } from './topics.js';
import { googlePage } from './google.js';
import { reminderSettings } from './reminders.js';
import { user } from './cloud.js';
import { mine } from './sharing.js';
import { accountPage } from './account.js';
import { LEVELS } from './modules/rating.js';
import { bao, baoName, baoPage } from './modules/bao.js';

const save = patch => set('settings', { type: 'settings', ...patch });
const choice = (label, name, options, fallback, about) => { const now = settings()[name] || fallback; return h('div', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('div', { class: 'switch', role: 'group', 'aria-label': label }, options.map(([v, l]) => h('button', { 'aria-pressed': String(now === v), onclick: () => save({ [name]: v }) }, l)))); };
const toggle = (label, on, change, about) => { const b = h('input', { type: 'checkbox', k: 'set' + label, onchange: e => change(e.target.checked) }); b.checked = on; return h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), b); };
const field = (label, name, attrs, about, number) => h('label', { class: 'setting' }, h('div', {}, h('span', {}, label), about && h('span', { class: 'meta' }, about)), h('input', { k: 'set' + name, value: settings()[name] || '', ...attrs, onchange: e => save({ [name]: number ? Number(e.target.value) || 0 : e.target.value.trim() }) }));
const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h3', {}, title), kids);

// A tiny calendar in the theme's own colours.
export const preview = t => { const p = paper(t, isDark()), heat = heatOf(t, isDark()); return h('span', { class: 'mock', 'aria-hidden': 'true', vars: { ground: p.ground, sheet: p.sheet, act: p.act, press: p.press } }, h('span', {}, [0, 2, 3, 4, 1, 3, 5, 4, 0, 3].map(n => h('i', n ? { vars: { c: heat[n - 1] } } : {}))), h('b')); };
function looks() {
  const now = settings().theme || 'ember', own = theme();
  const color = (label, value, change) => h('label', { class: 'swatch' }, h('input', { type: 'color', k: 'own' + label, value, onchange: e => change(e.target.value) }), h('span', {}, label));
  const mine = patch => save({ theme: 'own', own: { hue: own.hue, tint: own.tint, accent: own.accent, heat: own.heat, ...patch } });
  const hue = h('input', { type: 'range', min: 0, max: 359, k: 'ownhue', value: own.hue, 'aria-label': 'Background colour', onchange: e => mine({ hue: Number(e.target.value), tint: own.tint || 0.018 }) });
  const tint = h('input', { type: 'range', min: 0, max: 50, k: 'owntint', value: Math.round(own.tint * 1000), 'aria-label': 'Background strength', onchange: e => mine({ tint: Number(e.target.value) / 1000 }) });
  return [
    card('Colours', choice('Light or dark', 'mode', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'auto', 'Auto follows your device.'),
    h('div', { class: 'themes' }, [...Object.entries(THEMES), ...(settings().own ? [['own', { ...THEMES.ember, ...safeOwn(settings().own, THEMES.ember), name: 'Your own', about: '' }]] : [])].map(([id, t]) => h('button', { 'aria-pressed': String(now === id), onclick: () => save({ theme: id }) }, preview(t), h('span', { class: 'themename' }, t.name), h('span', { class: 'meta' }, t.about || 'Mixed by you'))))),
    card('Letters and shapes', choice('Text size', 'size', [['small', 'S'], ['normal', 'M'], ['large', 'L'], ['huge', 'XL']], 'normal'),
    choice('Contrast', 'contrast', [['auto', 'Auto'], ['normal', 'Soft'], ['strong', 'Strong']], 'auto', 'Strong makes small text and lines easier to see.'),
    choice('Spacing', 'space', [['tight', 'Tight'], ['normal', 'Normal'], ['airy', 'Airy']], 'normal'),
    choice('Corners', 'corners', [['square', 'Square'], ['normal', 'Soft'], ['round', 'Round']], 'normal'),
    choice('Lettering', 'font', [['plain', 'Plain'], ['rounded', 'Round'], ['serif', 'Book'], ['mono', 'Typed']], 'plain')),
    card('Mix your own theme', h('p', { class: 'meta' }, 'Changing anything here starts a theme of your own. Text stays readable whatever you pick.'),
    h('div', { class: 'mixer' }, h('label', {}, 'Background colour', hue), h('label', {}, 'How strong', tint)),
    h('div', { class: 'swatches' }, color('Buttons', own.accent || '#8a8480', v => mine({ accent: v })), heatOf(own, isDark()).map((c, i, all) => color(settings().words?.[i] || LEVELS[i], c, v => mine({ heat: all.map((x, j) => (j === i ? v : x)) })))),
    Array.isArray(own.heat) && h('button', { class: 'quiet', onclick: () => mine({ heat: THEMES.ember.heat }) }, 'Blend the day colours for me')),
  ];
}
function menu() {
  const list = enabled().filter(m => m.view && !m.corner), ids = list.map(m => m.id), all = allModules().map(m => m.id);
  const order = next => save({ order: [...next, ...all.filter(x => !next.includes(x))] }), move = (i, n) => { const next = [...ids]; [next[i], next[i + n]] = [next[i + n], next[i]]; order(next); };
  return [h('p', { class: 'meta' }, 'On a phone the first three sit beside Calendar, and the rest are under More. Drag them by the dots, or use the arrows.'),
    h('ol', { class: 'list' }, list.map((m, i) => h('li', { 'data-id': m.id }, h('span', { class: 'handle', 'aria-hidden': 'true', onpointerdown: e => arrange(e, e.currentTarget.closest('li'), { hold: 0, done: order }) }, '⠿'), h('span', { class: 'itemtext' }, moduleName(m)), h('button', { disabled: !i, 'aria-label': `Move ${moduleName(m)} up`, onclick: () => move(i, -1) }, '↑'), h('button', { disabled: i === list.length - 1, 'aria-label': `Move ${moduleName(m)} down`, onclick: () => move(i, 1) }, '↓')))),
    h('label', { class: 'setting' }, h('div', {}, 'Open the app on'), h('select', { k: 'setstart', value: settings().start || 'calendar', onchange: e => save({ start: e.target.value }) }, h('option', { value: 'calendar' }, 'Calendar'), list.map(m => h('option', { value: m.id }, moduleName(m)))))];
}
const PICS = {
  looks: 'M12 4a8 8 0 1 0 0 16c1.500 0 2-1 1.500-2-.6-1.300.2-2.500 1.700-2.500H17a3 3 0 0 0 3-3C20 7.500 16.500 4 12 4zM8 11h.1M11 7.800h.1M15 8.500h.1', words: 'M5 5h14v10h-8l-4 4v-4H5zM9 9h6M9 12h4', modules: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', google: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 12v5M9.500 14.800 12 17.300l2.500-2.500', bao: 'M12 7c2 0 9 2.500 9 8 0 4-4 5-9 5s-9-1-9-5c0-5.500 7-8 9-8zM9 13.500v.6M15 13.500v.6M10.700 16.500q1.300 1 2.600 0', remind: 'M6 17V11a6 6 0 0 1 12 0v6M4 17h16M10 20h4M12 3v2', targets: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.1',
};
const pic = id => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PICS[id] }));
function pages() {
  const s = settings(), off = s.off || {}, words = s.words || [], food = !s.nokcal && !off.shopping;
  return {
    looks: ['Look and feel', `Paint, paper and lettering. Now: ${theme().name}`, looks],
    words: ['Names', 'What things are called', () => [
      card('Names', field('App name', 'title', { maxlength: 24, placeholder: 'Little Dumpling' }), field('Your dumpling’s name', 'bao', { maxlength: 20, placeholder: 'Bao' })),
      card('Words for your days', h('div', { class: 'wordlist' }, LEVELS.map((l, i) => h('input', { class: `heat${i + 1}`, k: 'word' + i, maxlength: 12, 'aria-label': `Word for ${l}`, placeholder: l, value: words[i] || '', onchange: e => save({ words: LEVELS.map((_, j) => (j === i ? e.target.value.trim() : words[j] || '')) }) })))),
      h('button', { class: 'quiet', onclick: () => { ui.welcome = 1; requestRender(); scrollTo(0, 0); } }, 'Show the welcome again')]],
    ...(off.bao ? {} : { bao: [baoName(), 'His looks, and how he keeps you company', () => baoPage(card, choice, toggle, save)] }),
    modules: ['Features and menu', `${enabled().length} of ${allModules().length} on the table`, () => [
      card('Features', h('p', { class: 'meta' }, 'Clear away what you don’t use. Nothing you saved is deleted, so you can always put it back.'), allModules().map(m => [
        toggle(moduleName(m), isOn(m), v => save({ off: { ...off, [m.id]: !v } }), m.about),
        m.id === 'shopping' && !off.shopping && toggle('Count kcal and macros', counting(), v => save({ nokcal: !v }), 'Off keeps your kitchen, shopping list and meals, without the numbers.')])),
      card('Order in the menu', menu())]],
    calendar: ['Calendar', 'What each day shows, and what it asks you', () => [
      card('The month', toggle('Start weeks on Sunday', !!s.sunday, v => save({ sunday: v })), toggle('Show names of plans on each day', !!s.titles, v => save({ titles: v }), 'Off keeps the calendar calm: plans are listed underneath instead.'), toggle('Dots for busy days', !s.nodots, v => save({ nodots: !v })), toggle('Drawings on days', !s.nostickers, v => save({ nostickers: !v })), choice('Coming up shows', 'ahead', [['7', '7 days'], ['14', '14 days'], ['30', '30 days']], '14')),
      card('Each day', toggle('Ask about sleep', !s.nosleep, v => save({ nosleep: !v }), 'A small button under the day’s rating.'), toggle('Ask about medicine and symptoms', !s.nocare, v => save({ nocare: !v }), 'Another small button, right beside it.'))]],
    ...(off.plans && off.goals ? {} : { topics: ['Topics and colours', 'What things are about, and the colour that goes with it', () => card('', topicsCard())] }),
    ...(off.plans ? {} : { google: ['Google Calendar', 'See it here, next to your own plans', googlePage] }),
    remind: ['Reminders', 'A quiet knock, only for what you pick', () => card('', reminderSettings())],
    targets: ['Targets', 'Something to aim for, if you like aiming', () => card('', h('label', { class: 'setting' }, h('div', {}, h('span', {}, 'Study a week, in hours')), h('input', { k: 'setstudy', type: 'number', min: 0, max: 80, step: 0.5, placeholder: 'None', value: s.studyAim ? s.studyAim / 60 : '', onchange: e => save({ studyAim: Math.round((Number(e.target.value) || 0) * 60) }) })),
      food && field('kcal a day', 'kcal', { type: 'number', min: 0, max: 20000, step: 50, placeholder: 'None' }, '', true), food && field('Protein a day, in grams', 'protein', { type: 'number', min: 0, max: 1000, placeholder: 'None' }, '', true), field('Training points a day', 'trainAim', { type: 'number', min: 1, max: 500, placeholder: '10' }, '30 solid minutes is 9 points', true))],
  };
}
const go = id => { ui.setpage = id; ui.leaving = false; requestRender(); scrollTo(0, 0); };
export function settingsPage(leave) {
  const all = pages(), at = ui.setpage, page = at === 'account' ? ['Account', '', () => accountPage(leave)] : all[at];
  if (page) return h('div', { class: 'page setpage' }, h('button', { class: 'quiet back', onclick: () => go('') }, '‹ Settings'), h('div', { class: 'bar' }, h('h2', {}, page[0])), page[1] && at !== 'looks' && h('p', { class: 'meta lead' }, page[1]), page[2]());
  return h('div', { class: 'page setpage' }, h('div', { class: 'bar' }, h('h2', {}, 'Settings')),
    h('button', { class: 'whoami', onclick: () => go('account') }, h('span', { class: 'face' }, bao('happy')), h('span', {}, h('strong', {}, mine()?.name || 'Your account'), h('span', { class: 'meta' }, user()?.email || ''), h('span', { class: 'meta' }, 'Password, two-step sign-in, devices and your data')), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
    h('div', { class: 'setgrid' }, Object.entries(all).map(([id, [name, about]]) => h('button', { k: 'go' + id, onclick: () => go(id) }, h('span', { class: 'setpic' }, pic(id)), h('span', {}, h('strong', {}, name), h('span', { class: 'meta' }, about))))));
}
