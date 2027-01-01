// Talks to Supabase: sign-in, and reading and writing records.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const KEY = 'daybook-auth';
const base = SUPABASE_URL.replace(/\/+$/, '');
export const configured = !!(base && SUPABASE_KEY);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const user = () => read()?.user || null;

async function call(path, { token, body } = {}) {
  const headers = { apikey: SUPABASE_KEY };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), cache: 'no-store' });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON, e.g. a gateway error page */ }
  if (!res.ok) throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || `Error ${res.status}`), { status: res.status, code: data?.error_code || data?.code });
  return data;
}
function keep(s) {
  localStorage.setItem(KEY, JSON.stringify({ access: s.access_token, refresh: s.refresh_token, expires: Date.now() + s.expires_in * 1000, user: { id: s.user.id, email: s.user.email } }));
}
export async function signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { body: { email, password } })); }
export async function signOut() {
  const s = read();
  localStorage.removeItem(KEY);
  if (s) await call('/auth/v1/logout?scope=local', { token: s.access, body: {} }).catch(() => {});
}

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
    if (e.status !== 401) throw e;
    return call('/rest/v1/' + path, { token: await token(t), body });
  }
}
// Files in the private vault bucket. Only ever given encrypted bytes.
async function file(method, path, body) {
  const send = async t => {
    const bytes = body instanceof Uint8Array;
    const headers = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + t, ...(body && { 'Content-Type': bytes ? 'application/octet-stream' : 'application/json' }) };
    const res = await fetch(`${base}/storage/v1/object/${path}`, { method, headers, body: bytes ? body : body && JSON.stringify(body), cache: 'no-store' });
    if (res.ok) return method === 'GET' ? new Uint8Array(await res.arrayBuffer()) : null;
    const why = await res.json().catch(() => ({}));
    throw Object.assign(new Error(why.message || `Error ${res.status}`), { status: res.status, expired: res.status === 401 || /jwt|exp/i.test(why.message || '') });
  };
  const t = await token();
  try { return await send(t); } catch (e) { if (!e.expired) throw e; return send(await token(t)); }
}
export const upload = (name, bytes) => file('POST', `vault/${user().id}/${name}`, bytes);
export const fetchFile = name => file('GET', `authenticated/vault/${user().id}/${name}`);
export const deleteFiles = names => file('DELETE', 'vault', { prefixes: names.map(n => `${user().id}/${n}`) });
export const push = ops => rest('rpc/apply_ops', { ops });
export async function pull(since) {
  const out = [];
  for (;;) {
    const rows = await rest(`records?select=id,data,rev&rev=gt.${since}&order=rev.asc&limit=500`);
    out.push(...rows);
    if (rows.length < 500) return out;
    since = rows.at(-1).rev;
  }
}
