// Forgot your password: ask for an email, open its link or type its code, choose a new one.
import { h, ui, settle, sync, toast, requestRender } from './core.js';
import { user, askReset, openReset, readReset, setPassword, withCode, useSpare, handBack, renew } from './cloud.js';
import { LONG, missing, passIn } from './way-in.js';

const go = patch => { ui.reset = patch && { ...patch }; ui.reseterror = ''; requestRender(); };
const SAY = {
  over_email_send_rate_limit: 'Too many emails went out just now. Please try again in an hour.', over_request_rate_limit: 'That’s a lot of tries. Please wait a few minutes.',
  email_address_not_authorized: 'Little Dumpling can’t send email to that address yet. Ask the person who gave you your login.',
  mfa_verification_failed: 'That code isn’t right. Codes change every 30 seconds, so try the newest one.', code_needed: 'Type the code from your authenticator app as well.',
  spare_wrong: 'That spare code isn’t right, or it was used already.', spare_slow: 'Too many tries. Wait an hour, then try again.', insufficient_aal: 'Type the code from your authenticator app as well.',
  email_exists: 'That email can’t be used here. Try another one.', email_address_invalid: 'That email doesn’t look right.',
  otp_expired: 'That code is wrong, already used or too old. You can ask for a new one.', same_password: 'That’s the password you already had. Pick a different one.', weak_password: 'That password is too easy to guess. Try a longer or stranger one.',
};
export const say = e => SAY[e.code] || (e.status === 429 ? SAY.over_request_rate_limit : e.status === 401 || e.status === 403 ? 'That took a little too long. Please start again.' : e.status ? 'That didn’t work. Please try again.' : 'Can’t reach the sign-in service. Check your connection.');
const busy = async fn => {
  if (ui.resetting) return;
  ui.resetting = true; ui.reseterror = ''; requestRender();
  try { await fn(); } catch (e) { ui.reseterror = say(e); }
  ui.resetting = false; requestRender();
};
export const startReset = email => go({ step: 'ask', email });
export const resetting = () => !!ui.reset;
export async function takeLink() {
  const pass = passIn(location.hash);
  if (!pass) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (pass.failed) { go({ step: 'ask', email: '' }); ui.reseterror = 'That link was already used or is too old. If it was for a new password, ask for a new one here.'; return requestRender(); }
  if (pass.kind === 'half') return go({ step: 'half' });
  go({ step: 'wait' });
  // A new email is confirmed. This link's own pass isn't needed: whoever was signed in here stays, now under the new address.
  if (pass.kind === 'email') {
    try { const u = (await readReset(pass)).user; handBack(pass); if (user()?.id === u.id) await renew(); else if (!user()) ui.mail = u.email; go({ step: 'mailed', email: u.email }); } catch (e) { go({ step: 'mailed', email: '' }); }
    if (ui.account) ui.account.mailed = ''; return;
  }
  try { next(await readReset(pass)); } catch (e) { go({ step: 'ask', email: '' }); ui.reseterror = say(e); requestRender(); }
}
// With two-step sign-in on, the email alone isn't enough either.
const next = pass => go({ step: pass.factor ? 'code' : 'new', pass });
const back = () => h('button', { type: 'button', class: 'quiet', onclick: () => go(null) }, user() ? 'Back to Little Dumpling' : 'Back to sign in');
const oops = () => ui.reseterror && h('p', { class: 'error', role: 'alert' }, ui.reseterror);

// The authenticator app is gone. Also used on the ordinary sign-in page.
export const lostApp = () => h('button', { type: 'button', class: 'quiet', onclick: () => { ui.sparing = true; ui.reseterror = ui.signError = ''; requestRender(); } }, 'Lost your authenticator app?');
export function spareForm(pass, then) {
  const code = h('input', { k: 'spare', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 20, required: true, placeholder: 'ABCD-EFGH-JKLM' });
  return [h('p', {}, 'It works once, and turns two-step sign-in off. You can turn it on again with your new phone.'), h('form', { onsubmit: e => { e.preventDefault(); busy(async () => { const open = await useSpare(pass, code.value); code.value = ''; settle(code); ui.sparing = false; await then(open); toast('Two-step sign-in is off'); }); } },
    h('label', {}, 'Spare code', code), h('button', { class: 'primary', disabled: !!ui.resetting }, ui.resetting ? 'Checking…' : 'Use it')), oops(), h('button', { type: 'button', class: 'quiet', onclick: () => { ui.sparing = false; ui.reseterror = ''; requestRender(); } }, 'I have the app after all'),
  h('p', { class: 'meta' }, 'No spare code either? The person who gave you your login can help you back in.')];
}
export function resetPage(bao) {
  const r = ui.reset, page = (title, ...kids) => h('main', { class: 'signin' }, bao, h('h1', {}, title), kids);
  if (r.step === 'wait') return page('One moment, pouring…');
  if (r.step === 'half') return page('One down, one to go', h('p', {}, 'Thanks. Now open the link in the email to your other address as well, and your new email is set.'), back());
  if (r.step === 'mailed') return page('Your email is changed', h('p', {}, 'From now on you sign in with ', r.email ? h('strong', {}, r.email) : 'the new one', '.'), back());
  if (r.step === 'ask') {
    const email = h('input', { k: 'resetmail', type: 'email', autocomplete: 'username', required: true, value: r.email || '' });
    return page('Forgot your password?', h('p', {}, 'It happens. Type your email and we’ll send you a way back in.'),
      h('form', { onsubmit: e => { e.preventDefault(); const mail = email.value.trim(); busy(async () => { await askReset(mail); settle(email); go({ step: 'sent', email: mail }); }); } },
        h('label', {}, 'Email', email), h('button', { class: 'primary', disabled: !!ui.resetting }, ui.resetting ? 'Sending…' : 'Send the email')), oops(), back());
  }
  if (r.step === 'sent') {
    const code = h('input', { k: 'resetcode', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 12, required: true });
    return page('Have a look in your inbox', h('p', {}, 'If ', h('strong', {}, r.email), ' has an account here, an email is on its way. Open the link in it. It works once, for an hour.'),
      h('form', { onsubmit: e => { e.preventDefault(); const c = code.value.replace(/\D/g, ''); if (c) busy(async () => { const pass = await openReset(r.email, c); settle(code); next(pass); }); } },
        h('label', {}, 'Does it have a code? Type it here', code), h('button', { disabled: !!ui.resetting }, ui.resetting ? 'Checking…' : 'Use the code')), oops(),
      h('p', { class: 'meta' }, 'Nothing after a few minutes? Check your spam, or ask the person who gave you your login.'), back());
  }
  if (r.step === 'code') {
    const code = h('input', { k: 'resettwo', class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
    if (ui.sparing) return page('Use your spare code', spareForm(r.pass, pass => go({ step: 'new', pass })), back());
    return page('One more step', h('p', {}, 'Two-step sign-in is on for ', h('strong', {}, r.pass.user.email), '. Type the code from your authenticator app.'),
      h('form', { onsubmit: e => { e.preventDefault(); busy(async () => { const pass = await withCode(r.pass, code.value.replace(/\D/g, '')); settle(code); go({ step: 'new', pass }); }); } }, h('label', {}, 'Code', code), h('button', { class: 'primary', disabled: !!ui.resetting }, ui.resetting ? 'Checking…' : 'Carry on')), oops(), lostApp(), back());
  }
  const first = h('input', { k: 'newpass', type: 'password', autocomplete: 'new-password', required: true, maxlength: 72 }), again = h('input', { k: 'newpass2', type: 'password', autocomplete: 'new-password', required: true, maxlength: 72 });
  return page('Choose a new password', h('form', {
    onsubmit: e => {
      e.preventDefault();
      const p = first.value, need = missing(p);
      if (need || p !== again.value) { ui.reseterror = need ? `It still needs ${need}.` : 'Those two aren’t the same.'; return requestRender(); }
      busy(async () => {
        const stays = await setPassword(r.pass, p), mail = r.pass.user.email;
        settle(first, again); go(null); ui.mail = mail; ui.signError = '';
        toast(stays ? 'Your password is changed' : 'Your password is changed. Sign in with the new one.');
        if (stays) sync();
      });
    },
  }, h('p', {}, 'For ', h('strong', {}, r.pass.user.email)), h('input', { type: 'email', autocomplete: 'username', value: r.pass.user.email, readonly: true, hidden: true }),
  h('label', {}, 'New password', first), h('label', {}, 'The same again', again),
  h('p', { class: 'meta' }, `At least ${LONG} characters, with small letters, capitals, a number and a symbol. Your other devices are signed out within an hour, and nothing on them is lost.`),
  h('button', { class: 'primary', disabled: !!ui.resetting }, ui.resetting ? 'Saving…' : 'Save new password')), oops(), back());
}
