// Talks to Supabase: sign-in, and reading and writing records.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const KEY = 'daybook-auth';
const base = SUPABASE_URL.replace(/\/+$/, '');
export const configured = !!(base && SUPABASE_KEY);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const user = () => read()?.user || null;

async function call(path, { token, body, method } = {}) {
  const headers = { apikey: SUPABASE_KEY };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers, body: body && JSON.stringify(body), cache: 'no-store' });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON, e.g. a gateway error page */ }
  if (!res.ok) throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || `Error ${res.status}`), { status: res.status, code: data?.error_code || data?.code });
  return data;
}
function keep(s) {
  localStorage.setItem(KEY, JSON.stringify({ access: s.access_token, refresh: s.refresh_token, expires: Date.now() + s.expires_in * 1000, user: { id: s.user.id, email: s.user.email } }));
}
// With two-step sign-in on, the password only gets you a pass that opens nothing yet. It is handed back so the code can be asked for.
const second = u => u?.factors?.find(f => f.status === 'verified' && (f.factor_type || 'totp') === 'totp')?.id || '';
const asPass = s => ({ access: s.access_token, refresh: s.refresh_token, expires: s.expires_in, user: { id: s.user.id, email: s.user.email }, factor: second(s.user) });
const unpass = p => ({ access_token: p.access, refresh_token: p.refresh, expires_in: p.expires, user: p.user });
const knock = async (email, password) => asPass(await call('/auth/v1/token?grant_type=password', { body: { email, password } }));
export async function signIn(email, password) { const pass = await knock(email, password); if (pass.factor) return pass; keep(unpass(pass)); return null; }
async function stepTwo(pass, factor, code) {
  const ask = await call(`/auth/v1/factors/${factor}/challenge`, { token: pass.access, body: {} });
  return { ...asPass(await call(`/auth/v1/factors/${factor}/verify`, { token: pass.access, body: { challenge_id: ask.id, code } })), factor: '' };
}
export const withCode = (pass, code) => stepTwo(pass, pass.factor, code);
export const finish = pass => keep(unpass(pass));
export const handBack = pass => call('/auth/v1/logout?scope=local', { token: pass.access, body: {} }).catch(() => {});
export async function signOut() {
  const s = read();
  localStorage.removeItem(KEY);
  if (s) await call('/auth/v1/logout?scope=local', { token: s.access, body: {} }).catch(() => {});
}

// Forgot password. The server answers the same whether or not the email has an account.
export const askReset = email => call('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { body: { email } });
export const openReset = async (email, code) => asPass(await call('/auth/v1/verify', { body: { type: 'recovery', email, token: code } }));
export const readReset = async pass => { const u = await call('/auth/v1/user', { token: pass.access }); return { ...pass, user: { id: u.id, email: u.email }, factor: second(u) }; };
// Changing it ends every other session. Whoever was signed in here to the same account stays in; otherwise the one-off pass is handed back.
export async function setPassword(pass, password) {
  await call('/auth/v1/user', { method: 'PUT', token: pass.access, body: { password } });
  if (user()?.id === pass.user.id && pass.refresh) { keep({ access_token: pass.access, refresh_token: pass.refresh, expires_in: 0, user: pass.user }); return true; }
  await handBack(pass);
  return false;
}
// Proof that it's really you, for anything that matters: signs in once more, which gives a separate pass from just now.
async function prove(password, code) {
  const pass = await knock(user().email, password);
  if (!pass.factor) return pass;
  try { if (!code) throw Object.assign(new Error('Code needed'), { code: 'code_needed', status: 400 }); return await withCode(pass, code); } catch (e) { handBack(pass); throw e; }
}
const proven = async (password, code, fn) => { const pass = await prove(password, code); try { return await fn(pass.access); } finally { handBack(pass); } };
export const deleteAccount = (password, code) => proven(password, code, t => call('/rest/v1/rpc/account_delete', { token: t, body: {} }));
export const emptyAccount = (password, code) => proven(password, code, t => call('/rest/v1/rpc/account_empty', { token: t, body: {} }));
// Nothing changes until the links in the emails are opened. True if the server didn't ask for that.
export const changeEmail = (password, code, email) => proven(password, code, async t => (await call('/auth/v1/user?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'PUT', token: t, body: { email } })).email?.toLowerCase() === email.toLowerCase());
export const renew = async () => { await token(read()?.access); }; // picks up a changed email
// Changing it from Settings.
export async function changePassword(old, password, code) {
  const pass = await prove(old, code);
  try {
    await call('/auth/v1/user', { method: 'PUT', token: pass.access, body: { password, current_password: old } });
  } catch (e) { handBack(pass); throw e; }
  keep(unpass(pass));
}
// Two-step sign-in, with an authenticator app. Starting makes a secret for the app; nothing changes until a first code is right.
export const twoStep = async () => second(await call('/auth/v1/user', { token: await token() }));
export async function startTwoStep() {
  const t = await token(), u = await call('/auth/v1/user', { token: t });
  for (const f of u.factors || []) if (f.status !== 'verified') await call('/auth/v1/factors/' + f.id, { method: 'DELETE', token: t });
  const f = await call('/auth/v1/factors', { token: t, body: { factor_type: 'totp', friendly_name: 'Authenticator app', issuer: 'Little Dumpling' } });
  return { id: f.id, picture: f.totp.qr_code, secret: f.totp.secret };
}
export async function endTwoStep(code) { const id = await twoStep(); if (!id) return; await finishTwoStep(id, code); await account('spare', { make: false }).catch(() => {}); await call('/auth/v1/factors/' + id, { method: 'DELETE', token: await token() }); await token(read().access); }
export async function finishTwoStep(id, code) { finish(await stepTwo({ access: await token() }, id, code)); }

// A spare code, for when the authenticator app is gone. Making one needs a code from the app first; using one turns two-step sign-in off.
export const makeSpare = () => account('spare', { make: true });
export async function newSpare(code) { await finishTwoStep(await twoStep(), code); return makeSpare(); }
export async function useSpare(pass, code) {
  const said = await call('/rest/v1/rpc/account_use_spare', { token: pass.access, body: { code } });
  if (said !== 'ok') throw Object.assign(new Error(said), { code: 'spare_' + said, status: 400 });
  return { ...pass, factor: '' };
}

// Ends every other sign-in to this account. They find out within the hour, when their short pass runs out.
export const signOutOthers = async () => call('/auth/v1/logout?scope=others', { token: await token(), body: {} });

// Two tabs must not renew the same session at once, so take turns where the browser allows it.
const inTurn = fn => (navigator.locks ? navigator.locks.request('daybook-auth', fn) : fn());
async function token(rejected) {
  return inTurn(async () => {
    const s = read();
    if (!s) throw Object.assign(new Error('Signed out'), { signedOut: true });
    if (s.access !== rejected && s.expires - Date.now() > 60000) return s.access;
    try {
      keep(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }));
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { localStorage.removeItem(KEY); e.signedOut = true; }
      throw e;
    }
    return read().access;
  });
}
async function rest(path, body) {
  const t = await token();
  try { return await call('/rest/v1/' + path, { token: t, body }); } catch (e) {
    // "Not signed in" with a pass that looks fine: two-step sign-in was turned on from another device. Renewing it finds that out.
    if (e.status !== 401 && e.message !== 'Not signed in') throw e;
    return call('/rest/v1/' + path, { token: await token(t), body });
  }
}
export const remind = (name, body) => rest('rpc/reminder_' + name, body);
// Fetches a Google calendar through its private link. The server does the asking, because Google doesn't let a page do it.
export async function googleFeed(link) {
  const go = async t => fetch(base + '/functions/v1/google', { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ link }), cache: 'no-store' });
  let t = await token(), res = await go(t); if (res.status === 401) res = await go(await token(t));
  const text = await res.text(); if (res.ok) return text;
  let said = ''; try { said = JSON.parse(text).message || ''; } catch { /* not ours */ } throw Object.assign(new Error(said || `Error ${res.status}`), { status: res.status });
}
export const account = (name, body = {}) => rest('rpc/account_' + name, body);
export const share = (name, body) => rest('rpc/share_' + name, body);
export const push = ops => rest('rpc/apply_ops', { ops });
export async function pull(since) {
  const out = [];
  for (;;) {
    const rows = await rest(`records?select=id,data,rev&rev=gt.${since}&order=rev.asc&limit=200`);
    out.push(...rows);
    if (rows.length < 200) return out;
    since = rows.at(-1).rev;
  }
}
