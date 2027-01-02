// What you can do about your own account without asking anyone: another email, your devices, a spare code, starting fresh, and leaving for good.
import { h, ui, settle, toast, requestRender, startOver, fmt } from './core.js';
import { user, changeEmail, deleteAccount, emptyAccount, renew, account, makeSpare, newSpare } from './cloud.js';
import { deviceName } from './way-in.js';
import { things } from './sharing.js';
import { a, busy, show, oops, row, opener, secret, codeBox, digits, neat, copy } from './account-parts.js';

// Your password again, and the code too if two-step sign-in is on. Gives back the fields and what to do with them.
function proof(k) {
  const pass = secret(k + 'pass', 'current-password'), code = a.two && codeBox(k + 'code');
  return { fields: [h('input', { type: 'email', autocomplete: 'username', value: user()?.email || '', readonly: true, hidden: true }), h('label', {}, 'Your password', pass), code && h('label', {}, 'Code from your authenticator app', code)],
    run: fn => busy(async () => { await fn(pass.value, code ? digits(code) : '').catch(x => { if (x.code === 'code_needed') a.two = 'yes'; throw x; }); for (const x of [pass, code]) if (x) { x.value = ''; settle(x); } }) };
}

export function emailRow() {
  const mail = h('input', { k: 'newmail', type: 'email', autocomplete: 'email', required: true, maxlength: 200 }), p = a.open === 'mail' && proof('mail');
  return [row('Email', user()?.email || '', opener('mail', 'Change', 'email')), a.mailed && h('p', { class: 'meta', role: 'status' }, `Waiting for you to confirm ${a.mailed}. Open the links in the emails we sent to your old and your new address.`),
    p && h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); const to = mail.value.trim(); if (to.toLowerCase() === user()?.email?.toLowerCase()) return show({ error: 'That’s the email you already have.' }); p.run(async (pass, code) => { const now = await changeEmail(pass, code, to); mail.value = ''; settle(mail); a.open = ''; if (now) { await renew(); toast('Your email is changed'); } else a.mailed = to; }); } },
      h('label', {}, 'New email', mail), p.fields, h('p', { class: 'meta' }, 'We’ll send a link to your old and your new address. It changes once you’ve opened both, so nobody can take your account to another mailbox.'), oops(), h('div', { class: 'row' }, h('button', { class: 'primary', disabled: a.busy }, a.busy ? 'Sending…' : 'Send the links')))];
}

// Shown once, when it's made.
export const spareBox = () => a.spare && h('div', { class: 'inner', role: 'status' }, h('p', {}, h('strong', {}, 'Your spare code'), '. If you ever lose your authenticator app, this gets you back in, once. Write it down or keep it in a password manager. It won’t be shown again.'),
  h('p', { class: 'code' }, neat(a.spare)), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => copy(neat(a.spare)) }, 'Copy it'), h('button', { onclick: () => show({ spare: '' }) }, 'I’ve kept it')));
// Right after turning two-step sign-in on. If it fails, the button for it is still there.
export async function firstSpare() { try { a.spare = await makeSpare(); if (a.info) a.info.spare = true; } catch { /* made later */ } }
export function spareRow() {
  const code = codeBox('sparecode');
  return [row('Spare code', a.info?.spare ? 'You have one. A new one replaces it.' : 'For when you lose your authenticator app. Without one, only the person who runs this Little Dumpling can let you back in.', opener('spare', a.info?.spare ? 'New one' : 'Make one', 'spare code')),
    a.open === 'spare' && h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); busy(async () => { const made = await newSpare(digits(code)); code.value = ''; settle(code); Object.assign(a, { open: '', spare: made, info: { ...a.info, spare: true } }); }); } }, h('label', {}, 'Code from your authenticator app', code), oops(), h('div', { class: 'row' }, h('button', { class: 'primary', disabled: a.busy }, a.busy ? 'Checking…' : 'Make a spare code')))];
}

const when = iso => { const d = iso.slice(0, 10); return fmt(d, { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== new Date().getFullYear().toString() ? { year: 'numeric' } : {}) }); };
export function deviceList() {
  const list = [...(a.info?.devices || [])].sort((x, y) => y.here - x.here), shown = ui.open.devices ? list : list.slice(0, 5);
  if (!list.length) return null;
  return [h('ul', { class: 'list devices' }, shown.map(d => h('li', {}, h('span', { class: 'itemtext' }, h('span', {}, h('span', { class: 'title' }, deviceName(d.what)), h('span', { class: 'meta' }, d.here ? 'This device' : `Last active ${when(d.seen)}, signed in ${when(d.since)}`))),
    !d.here && h('button', { k: 'dev' + d.id, disabled: a.busy, 'aria-label': `Sign out ${deviceName(d.what)}, signed in ${when(d.since)}`, onclick: () => busy(async () => { await account('device_out', { device: d.id }); a.info = { ...a.info, devices: a.info.devices.filter(x => x.id !== d.id) }; toast('Signed out. That device lets go within the hour.'); }) }, 'Sign out')))),
    list.length > shown.length && h('button', { class: 'quiet', onclick: () => { ui.open.devices = true; requestRender(); } }, `Show all ${list.length}`)];
}

export function leavingCard(leave) {
  const mine = things().filter(t => t.mine && t.with.length).length, shared = mine > 0 && h('p', {}, `${mine === 1 ? 'The thing you share' : `The ${mine} things you share`} with others will disappear for them too.`);
  const copyFirst = h('button', { type: 'button', onclick: () => { show({ open: 'copy' }); setTimeout(() => document.querySelector('[data-k=copypass]')?.focus(), 60); } }, 'Download a copy first');
  const fresh = a.open === 'fresh' && proof('fresh'), bye = a.open === 'bye' && proof('bye');
  return [row('Start fresh', 'Erases everything you wrote, and keeps your login.', opener('fresh', 'Erase everything', 'start fresh')),
    fresh && h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); fresh.run(async (p, c) => { await emptyAccount(p, c); await startOver(); Object.assign(ui, { started: false, view: 'calendar', setpage: '', open: {} }); toast('Everything is erased. A clean page.'); }); } },
      h('p', {}, 'This erases every entry, note, picture and setting, on all your devices. You’ll no longer be connected with anyone. It happens straight away and can’t be undone.'), shared, fresh.fields, oops(), h('div', { class: 'row' }, h('button', { class: 'danger', disabled: a.busy }, a.busy ? 'Erasing…' : 'Erase everything for good'), copyFirst)),
    row('Delete my account', 'Removes your login and everything in it.', opener('bye', 'Delete', 'my account')),
    bye && h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); bye.run(async (p, c) => { await deleteAccount(p, c); ui.mail = ''; await leave(); toast('Your account and everything in it is deleted.'); }); } },
      h('p', {}, 'This deletes your login and everything you wrote, for good. It happens straight away, can’t be undone, and nobody can bring it back for you.'), shared, bye.fields, oops(), h('div', { class: 'row' }, h('button', { class: 'danger', disabled: a.busy }, a.busy ? 'Deleting…' : 'Delete my account for good'), copyFirst))];
}
