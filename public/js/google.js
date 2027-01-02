// Google Calendar, to look at only. The private link is kept with your other things; the events it gives stay on this device.
import { h, ui, all, set, newId, remove, settings, today, addDays, toast, settle, requestRender, link } from './core.js';
import { user, googleFeed } from './cloud.js';
import { readCalendar, goodLink } from './ics.js';
import { TINTS } from './tints.js';

const BOX = 'daybook-app', FRESH = 30 * 6e4;
let kept = { owner: '', cals: {} }, days = null, loaded = false, busy = false;
const calendars = () => all('google'), box = async () => caches.open(BOX);
async function save() { try { const c = await box(); if (Object.keys(kept.cals).length) await c.put('google', new Response(JSON.stringify(kept))); else await c.delete('google'); } catch { /* no storage here: shown while the app is open */ } }
const forget = () => { kept = { owner: '', cals: {} }; days = null; loaded = false; save(); };
document.addEventListener('signed-out', forget);

// Every day with what is going on then, worked out once.
function build() {
  days = new Map();
  for (const c of calendars()) for (const e of kept.cals[c.id]?.list || []) { const p = { ...e, tint: c.tint || '', outside: c.name || 'Google Calendar', repeat: '', quiet: false }; for (let i = 0; i < e.days; i++) { const d = addDays(e.date, i); if (!days.has(d)) days.set(d, []); days.get(d).push({ ...p, from: e.date }); } }
  return days;
}
let drawnFor = '';
const fresh = () => { const key = calendars().map(c => c.id + c.tint + c.name).join(); if (key !== drawnFor) { drawnFor = key; days = null; } return days || build(); };
export const outsideOn = date => (loaded && calendars().length ? fresh().get(date) || [] : []);
export const outsideFrom = date => outsideOn(date).filter(e => e.from === date);

const WHY = { 400: 'That isn’t a private Google Calendar link.', 404: 'Google says this link no longer works. Copy it again and connect it once more.', 413: 'That calendar is too big to show here.' };
async function fetchOne(c) {
  try { kept.cals[c.id] = { at: Date.now(), list: readCalendar(await googleFeed(c.link), addDays(today(), -62), addDays(today(), 400)), error: '' }; } catch (e) {
    if (e.signedOut) return; const missing = e.status === 404 && /function/i.test(e.message);
    kept.cals[c.id] = { at: Date.now(), list: kept.cals[c.id]?.list || [], error: missing ? 'The Google helper isn’t set up on the server yet.' : WHY[e.status] || (e.status ? 'Google couldn’t be reached just now. It tries again by itself.' : e.message.includes('calendar') ? e.message : 'No connection just now. It tries again by itself.') };
  }
}
export async function refreshGoogle(force) {
  if (busy || !user() || !['online', 'offline'].includes(link.state)) return;
  busy = true;
  try {
    if (!loaded || kept.owner !== user().id) { let was = null; try { was = await (await (await box()).match('google'))?.json(); } catch { /* nothing kept */ } kept = was?.owner === user()?.id && was.cals ? was : { owner: user()?.id || '', cals: {} }; loaded = true; days = null; if (calendars().length) requestRender(); }
    const list = calendars(), old = Object.keys(kept.cals).filter(id => !list.some(c => c.id === id)); for (const id of old) delete kept.cals[id];
    const due = link.state === 'online' ? list.filter(c => force || Date.now() - (kept.cals[c.id]?.at || 0) > FRESH) : [];
    if (due.length) await Promise.all(due.map(fetchOne));
    if (due.length || old.length) { days = null; if (user()?.id === kept.owner) await save(); requestRender(); }
  } finally { busy = false; }
}
setInterval(() => { if (!document.hidden) refreshGoogle(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGoogle(); });

// ---------- its page in Settings ----------
async function connect(field, name) {
  const at = goodLink(field.value); ui.googleError = '';
  if (!at) { ui.googleError = 'That isn’t the right link. It starts with https://calendar.google.com/calendar/ical/, has “private-” in it and ends in basic.ics.'; return requestRender(); }
  if (calendars().some(c => c.link === at)) { ui.googleError = 'That calendar is already here.'; return requestRender(); }
  ui.googling = true; requestRender();
  const id = newId('google'), c = { id, link: at }; while (busy) await new Promise(r => setTimeout(r, 100)); await refreshGoogle(); await fetchOne(c); ui.googling = false;
  if (kept.cals[id]?.error) { ui.googleError = kept.cals[id].error; delete kept.cals[id]; return requestRender(); }
  const title = name.value.trim() || 'Google Calendar', n = kept.cals[id].list.length; field.value = ''; name.value = ''; settle(field, name); set(id, { type: 'google', link: at, name: title, tint: '5' }); save(); toast(n ? `${title} is on your calendar` : `${title} is connected. Nothing in it for the coming year yet.`);
}
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
export function googlePage() {
  const list = calendars(), field = h('input', { k: 'glink', type: 'password', autocomplete: 'off', spellcheck: 'false', required: true, placeholder: 'https://calendar.google.com/calendar/ical/…' }), name = h('input', { k: 'gname', maxlength: 40, placeholder: 'e.g. Work' });
  const bell = h('input', { type: 'checkbox', k: 'gbell', onchange: e => set('settings', { type: 'settings', googleRemind: e.target.checked }) }); bell.checked = !!settings().googleRemind;
  return [
    list.length > 0 && h('section', { class: 'card' }, h('h3', {}, 'Connected'), list.map(c => { const k = kept.cals[c.id]; return h('div', { class: 'gcal' }, h('div', { class: 'row' }, h('strong', {}, c.name), h('button', { class: 'quiet', k: 'goff' + c.id, onclick: () => remove([c.id], `${c.name} is disconnected. Nothing changed in Google.`) }, 'Disconnect')), h('p', { class: k?.error ? 'error' : 'meta' }, k?.error || (k ? `${k.list.length} events, looked ${ago(k.at)}` : 'Looking…')),
      h('div', { class: 'evtints', role: 'group', 'aria-label': `Colour of ${c.name}` }, TINTS.map(([t, l]) => h('button', { k: `gt${c.id}${t}`, class: `tint-${t || 'none'}`, 'aria-label': l, title: l, 'aria-pressed': String((c.tint || '') === t), onclick: () => set(c.id, { tint: t }) })))); }),
      h('label', { class: 'setting' }, h('div', {}, h('span', {}, 'Remind me about these too'), h('span', { class: 'meta' }, 'Off, because Google usually does that already.')), bell),
      h('button', { onclick: async () => { await refreshGoogle(true); toast('Up to date'); } }, 'Look again now')),
    h('section', { class: 'card' }, h('h3', {}, list.length ? 'Add another' : 'Connect a calendar'), h('p', { class: 'meta' }, 'Your Google events show up in your calendar here. Little Dumpling can only read them, never change them.'),
      h('ol', { class: 'steps' }, h('li', {}, 'On a computer, open ', h('a', { href: 'https://calendar.google.com/calendar/r/settings', target: '_blank', rel: 'noopener noreferrer' }, 'Google Calendar’s settings'), '.'), h('li', {}, 'On the left, under “Settings for my calendars”, pick your calendar.'), h('li', {}, 'Scroll down to “Secret address in iCal format” and copy it.'), h('li', {}, 'Paste it here.')),
      h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); if (!ui.googling) connect(field, name); } }, h('label', {}, 'Secret address', field), h('label', {}, 'What to call it', name), h('button', { class: 'primary', disabled: !!ui.googling }, ui.googling ? 'Fetching…' : 'Connect')), ui.googleError && h('p', { class: 'error', role: 'alert' }, ui.googleError),
      h('p', { class: 'meta' }, 'Anyone with that address can read the calendar, so treat it like a password. If it ever gets out, press “Reset” beside it in Google. A work calendar may not offer one.')),
  ];
}
