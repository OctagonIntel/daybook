// Settings > Account: everything about you and your login in one place. Who you are, password, two-step sign-in, devices, your data.
import { h, ui, waiting, exportData, today, toast, settle, requestRender, enabled } from './core.js';
import { user, signOutOthers, changePassword, twoStep, startTwoStep, finishTwoStep, endTwoStep } from './cloud.js';
import { LONG, missing } from './way-in.js';
import { say } from './reset.js';
import { things, mine } from './sharing.js';
import { lockCopy } from './safekeeping.js';
import { restoreRow, binPage } from './bin.js';
import { bao } from './modules/bao.js';

const a = ui.account = { open: '', two: null, error: '', busy: false }; // two: null while unknown, then '' or the id of your authenticator
const show = patch => { Object.assign(a, { error: '' }, patch); requestRender(); };
async function busy(fn) { if (a.busy) return; show({ busy: true }); try { await fn(); } catch (e) { a.error = e.code === 'invalid_credentials' ? 'That isn’t your current password.' : say(e); } a.busy = false; requestRender(); }
const look = async () => { if (a.asking) return; a.asking = true; try { a.two = await twoStep(); } catch { a.two = null; a.unsure = true; } a.asking = false; requestRender(); };
document.addEventListener('signed-out', () => Object.assign(a, { open: '', two: null, error: '', fresh: null }));

const oops = () => a.error && h('p', { class: 'error', role: 'alert' }, a.error);
const row = (title, about, ...end) => h('div', { class: 'setting' }, h('div', {}, h('span', {}, title), about && h('span', { class: 'meta' }, about)), end);
const opener = (id, text) => h('button', { 'aria-expanded': String(a.open === id), onclick: () => show({ open: a.open === id ? '' : id, fresh: null }) }, a.open === id ? 'Close' : text);
const secret = (k, auto) => h('input', { k, type: 'password', autocomplete: auto, required: true, maxlength: 72 });
const codeBox = k => h('input', { k, class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true, placeholder: '000000' });
const digits = el => el.value.replace(/\D/g, '');

function passwordForm() {
  const old = secret('oldpass', 'current-password'), first = secret('setpass', 'new-password'), again = secret('setpass2', 'new-password'), code = a.two && codeBox('passcode');
  return h('form', { class: 'inner', onsubmit: e => {
    e.preventDefault(); const p = first.value, need = missing(p);
    if (need || p !== again.value) return show({ error: need ? `It still needs ${need}.` : 'Those two aren’t the same.' });
    busy(async () => { await changePassword(old.value, p, code && digits(code)).catch(x => { if (x.code === 'code_needed') a.two = 'yes'; throw x; }); for (const x of [old, first, again, code]) if (x) { x.value = ''; settle(x); } a.open = ''; toast('Your password is changed'); });
  } }, h('input', { type: 'email', autocomplete: 'username', value: user()?.email || '', readonly: true, hidden: true }),
  h('label', {}, 'Current password', old), h('label', {}, 'New password', first), h('label', {}, 'New password again', again), code && h('label', {}, 'Code from your authenticator app', code),
  h('p', { class: 'meta' }, `At least ${LONG} characters, with small letters, capitals, a number and a symbol. Your other devices are signed out within an hour.`), oops(), h('div', { class: 'row' }, h('button', { class: 'primary', disabled: a.busy }, a.busy ? 'Saving…' : 'Change password')));
}
function twoForm() {
  const code = codeBox('twocode');
  if (a.two) return h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); busy(async () => { await endTwoStep(digits(code)); code.value = ''; settle(code); a.two = ''; a.open = ''; toast('Two-step sign-in is off'); }); } },
    h('p', {}, 'Turning it off means your password alone opens Little Dumpling again.'), h('label', {}, 'Code from your authenticator app', code), oops(), h('div', { class: 'row' }, h('button', { class: 'danger', disabled: a.busy }, a.busy ? 'Checking…' : 'Turn it off')));
  if (!a.fresh) return h('div', { class: 'inner' }, h('p', {}, 'After your password, Little Dumpling asks for a 6-digit code from an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or the one in your password manager.'),
    h('p', { class: 'meta' }, 'If you lose that app, only the person who runs this Little Dumpling can let you back in. Keep the secret key from the next step somewhere safe.'), oops(), h('div', { class: 'row' }, h('button', { class: 'primary', disabled: a.busy, onclick: () => busy(async () => { a.fresh = await startTwoStep(); }) }, a.busy ? 'One moment…' : 'Set it up')));
  const svg = a.fresh.picture.slice(a.fresh.picture.indexOf('<svg'));
  return h('form', { class: 'inner', onsubmit: e => { e.preventDefault(); busy(async () => { await finishTwoStep(a.fresh.id, digits(code)); code.value = ''; settle(code); a.two = a.fresh.id; a.fresh = null; a.open = ''; toast('Two-step sign-in is on'); }); } },
    h('ol', { class: 'steps' }, h('li', {}, 'Scan this with your authenticator app.', h('img', { class: 'qr', src: 'data:image/svg+xml,' + encodeURIComponent(svg), alt: 'Square code to scan', width: 190, height: 190 }), h('details', {}, h('summary', {}, 'On this phone, or can’t scan?'), h('p', {}, 'Type this key into the app instead:'), h('p', { class: 'key' }, a.fresh.secret.match(/.{1,4}/g).join(' ')), h('button', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(a.fresh.secret); toast('Copied'); } catch { toast('Copying isn’t allowed here'); } } }, 'Copy the key'))),
      h('li', {}, h('label', {}, 'Type the code it shows', code))), oops(), h('div', { class: 'row' }, h('button', { class: 'primary', disabled: a.busy }, a.busy ? 'Checking…' : 'Turn it on')));
}
async function endOthers() { await busy(async () => { await signOutOthers(); toast('Your other devices are signed out'); }); if (a.error) toast(a.error); }

// Asks for a password first; leaving it empty makes a plain file.
function copyForm() {
  const pass = h('input', { k: 'copypass', type: 'password', autocomplete: 'new-password', maxlength: 200 }), again = h('input', { k: 'copyagain', type: 'password', autocomplete: 'new-password', maxlength: 200 });
  return h('form', { class: 'inner', onsubmit: async e => { e.preventDefault(); const p = pass.value; if (p && p.length < 8) return toast('Use at least 8 characters, or leave it empty'); if (p !== again.value) return toast('Those two passwords aren’t the same'); pass.value = again.value = ''; settle(pass, again); a.open = ''; try { await download(p); } catch { toast('The copy couldn’t be made on this device'); } requestRender(); } },
    h('label', {}, 'Password (optional)', pass), h('label', {}, 'Password again', again), h('p', { class: 'meta' }, 'With a password, nobody can read the file without it. Nobody can recover it for you either, so write it down somewhere safe.'), h('div', { class: 'row' }, h('button', { class: 'primary' }, 'Download')));
}
async function download(pass) {
  const shared = things().map(({ id, kind, title, body, entries, owner, mine: own, at }) => ({ id, kind, title, body, owner: own ? '' : owner, at, entries: entries.map(e => ({ text: e.text, got: e.got })) })), text = exportData({ shared });
  const l = h('a', { href: URL.createObjectURL(new Blob([pass ? await lockCopy(text, pass) : text], { type: 'application/json' })), download: `daybook-${today()}.json` });
  l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000);
}
export function accountPage(leave) {
  if (a.two === null && !a.unsure) setTimeout(look, 0);
  const sharing = enabled().some(m => m.id === 'shared'), card = (title, ...kids) => h('section', { class: 'card' }, h('h3', {}, title), kids);
  return [
    h('div', { class: 'whoami' }, h('span', { class: 'face' }, bao('happy')), h('div', {}, h('strong', {}, mine()?.name || 'You'), h('span', { class: 'meta' }, user()?.email || ''))),
    sharing && card('With others', row('Your name for others', mine() ? `People you share with see “${mine().name}”.` : 'Only needed if you share something.', h('button', { onclick: () => { ui.sharename = !!mine(); ui.view = 'shared'; ui.sharedopen = ''; requestRender(); scrollTo(0, 0); } }, mine() ? 'Change' : 'Choose one'))),
    card('Signing in', row('Password', '', opener('pass', 'Change')), a.open === 'pass' && passwordForm(),
      row('Two-step sign-in', a.two ? 'On. A password alone can’t open your Little Dumpling.' : a.two === '' ? 'Off. A code from your phone makes a stolen password useless.' : a.unsure ? 'Needs a connection to check.' : 'Checking…', a.two !== null ? opener('two', a.two ? 'Turn off' : 'Turn on') : a.unsure && h('button', { onclick: () => { a.unsure = false; requestRender(); } }, 'Try again')), a.open === 'two' && a.two !== null && twoForm()),
    card('Your devices', h('p', {}, 'To use another device, open ', h('strong', { class: 'address' }, location.origin + location.pathname), ' there and sign in.'),
      row('Lost a phone, or used a shared computer?', 'Signs out everywhere but here. They lose access within an hour, and Little Dumpling clears its copy the next time it opens there with a connection.', h('button', { disabled: a.busy, onclick: endOthers }, 'Sign out others'))),
    card('Your things', h('p', { class: 'meta' }, 'Everything is stored in your account, with a copy on this device so it works offline.'), row('Keep a copy', 'One file with everything in it, pictures and shared things included.', opener('copy', 'Download')), a.open === 'copy' && copyForm(),
      row('Bring a copy back', 'Nothing newer is deleted.', restoreRow()), h('details', { open: ui.open.bin, ontoggle: e => { ui.open.bin = e.target.open; } }, h('summary', {}, 'Recently deleted'), binPage())),
    card('The small print', h('p', {}, h('a', { href: 'privacy.html' }, 'Privacy'), ' · ', h('a', { href: 'terms.html' }, 'Terms of use'))),
    h('div', { class: 'row leaving' }, ui.leaving ? [h('p', { class: 'error' }, `${waiting()} unsynced ${waiting() === 1 ? 'change' : 'changes'} on this device will be lost.`), h('button', { class: 'danger', onclick: leave }, 'Sign out anyway'), h('button', { onclick: () => { ui.leaving = false; requestRender(); } }, 'Stay signed in')] : h('button', { onclick: () => { if (waiting()) { ui.leaving = true; requestRender(); } else leave(); } }, 'Sign out')),
  ];
}
