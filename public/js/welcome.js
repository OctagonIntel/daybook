// The first visit: a short hello in four steps, for someone whose book is still empty. Every choice can be changed later in Settings.
import { h, ui, settings, set, link, everything, allModules, isOn, moduleName, requestRender } from './core.js';
import { THEMES } from './looks.js';
import { bao, baoName } from './modules/bao.js';

const save = patch => set('settings', { type: 'settings', ...patch });
// Nothing saved yet except choices made right here. (Erased entries have no type.) Waits for the first answer from the server, so nobody's full book looks empty.
export const isFirst = (records, state, saved) => state === 'online' && !saved.welcomed && records.every(r => !r.type || r.type === 'settings');
export const welcoming = () => !!ui.welcome || (!ui.started && isFirst(everything(), link.state, settings()));
const end = patch => { save({ welcomed: true }); Object.assign(ui, { welcome: 0, started: true, view: 'calendar' }, patch); requestRender(); scrollTo(0, 0); };
const to = n => { ui.welcome = n; requestRender(); scrollTo(0, 0); document.querySelector('.welcome h1')?.focus({ preventScroll: true }); };
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const homeTip = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'In Safari, tap Share, then Add to Home Screen.' : /Android/.test(navigator.userAgent) ? 'Open your browser’s menu and tap Add to Home screen, or Install.' : 'Look for the install button in your browser’s address bar.');

const STEPS = [
  () => ['party', `Hello, I’m ${baoName()}`, h('p', {}, 'Welcome to Little Dumpling. It’s a warm little place for your days: how they went, what’s coming, and whatever you’d like to remember.'), h('p', { class: 'meta' }, 'It’s yours alone unless you choose to share something. ', h('a', { href: 'privacy.html' }, 'How your privacy works')),
    h('label', {}, 'Prefer another name for me?', h('input', { k: 'welcomebao', maxlength: 20, placeholder: 'Bao', value: settings().bao || '', onchange: e => save({ bao: e.target.value.trim() }) }))],
  preview => ['love', 'Pick your paint', h('p', {}, 'Every day you rate gets a colour. Which set feels like you?'),
    h('div', { class: 'themes' }, Object.entries(THEMES).map(([id, t]) => h('button', { k: 'wel' + id, 'aria-pressed': String((settings().theme || 'ember') === id), onclick: () => save({ theme: id }) }, preview(t), h('span', { class: 'themename' }, t.name))))],
  () => ['happy', 'What goes on the table?', h('p', {}, 'Tap away anything you don’t need. You can put it back whenever you like.'),
    h('div', { class: 'chips big' }, allModules().filter(m => !['rating', 'search'].includes(m.id)).map(m => h('button', { k: 'welm' + m.id, 'aria-pressed': String(isOn(m)), title: m.about, onclick: () => save({ off: { ...(settings().off || {}), [m.id]: isOn(m) } }) }, moduleName(m))))],
  () => ['nap', 'The kettle’s on', h('p', {}, 'That’s all I need. A few small things, now or later:'),
    h('div', { class: 'welcomelist' }, [
      ['Choose your own password', 'Whoever made your login knows the first one.', () => end({ view: 'settings', setpage: 'account' })],
      ['Turn on reminders', 'A quiet knock, only for what you pick.', () => end({ view: 'settings', setpage: 'remind' })],
    ].map(([name, about, go]) => h('button', { onclick: go }, h('strong', {}, name), h('span', { class: 'meta' }, about))),
    !standalone() && h('div', {}, h('strong', {}, 'Keep me on your home screen'), h('span', { class: 'meta' }, homeTip())))],
];
export function welcomePage(preview) {
  ui.welcome ||= 1; // stays open from here, also if the connection drops
  const n = Math.min(ui.welcome, STEPS.length), last = n === STEPS.length, [mood, title, ...body] = STEPS[n - 1](preview);
  return h('main', { class: 'welcome' }, h('div', { class: 'welcometop' }, h('span', { class: 'meta' }, `${n} of ${STEPS.length}`), !last && h('button', { class: 'quiet', onclick: () => end() }, 'Skip')),
    bao(mood), h('h1', { tabindex: -1 }, title), body,
    h('div', { class: 'welcomeend' }, n > 1 && h('button', { onclick: () => to(n - 1) }, 'Back'), h('button', { class: 'primary', onclick: () => (last ? end() : to(n + 1)) }, last ? 'Open my calendar' : 'Next')));
}
