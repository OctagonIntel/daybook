// Try the app without Supabase: npm run dev, then sign in with test@example.com / test. Nothing is kept.
// friend@example.com / test is a second person, for trying out sharing.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { database } from './stand-in.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const PORT = Number(process.env.PORT) || 8421, USERS = { 'test@example.com': '00000000-0000-0000-0000-00000000000a', 'friend@example.com': '00000000-0000-0000-0000-00000000000b' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const { as: ask, pg } = await database(Object.values(USERS));
let n = 0;
const passes = {}, renewals = {}, words = {}, mails = {}, WHO = u => Object.keys(USERS).find(m => USERS[m] === u);
const steps = {}, strong = new Set(); // two-step sign-in: the code is always 123456
const person = m => ({ id: USERS[m], email: m, factors: steps[m] ? [steps[m]] : [] });
// Forgot password: the email's link is printed here instead of sent, and its code is always 12345678.

http.createServer(async (req, res) => {
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
  const url = new URL(req.url, 'http://x');
  const parts = [];
  for await (const c of req) parts.push(c);
  const raw = Buffer.concat(parts);
  const body = raw.length && req.headers['content-type'] === 'application/json' ? JSON.parse(raw) : {};
  try {
    if (url.pathname === '/auth/v1/token') {
      const ok = url.searchParams.get('grant_type') === 'password' ? body.password === (words[body.email] || 'test') && USERS[body.email] && body.email : renewals[body.refresh_token];
      if (!ok) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      const access = 'access' + ++n, refresh = 'refresh' + n; passes['Bearer ' + access] = USERS[ok]; renewals[refresh] = ok;
      if (url.searchParams.get('grant_type') !== 'password') { if (steps[ok]?.status === 'verified') strong.add('Bearer ' + access); }
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: person(ok) });
    }
    if (url.pathname === '/auth/v1/recover') {
      if (USERS[body.email]) { mails[body.email] = true; const access = 'reset' + ++n; passes['Bearer ' + access] = USERS[body.email]; renewals['r' + access] = body.email; console.log(`${url.searchParams.get('redirect_to')}#access_token=${access}&refresh_token=r${access}&expires_in=3600&type=recovery`); }
      return send(200, {});
    }
    if (url.pathname === '/auth/v1/verify') {
      if (body.type !== 'recovery' || body.token !== '12345678' || !mails[body.email]) return send(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      delete mails[body.email]; const access = 'code' + ++n; passes['Bearer ' + access] = USERS[body.email]; renewals['r' + access] = body.email;
      return send(200, { access_token: access, refresh_token: 'r' + access, expires_in: 3600, user: person(body.email) });
    }
    if (url.pathname === '/auth/v1/user') {
      const mail = WHO(passes[req.headers.authorization]); if (!mail) return send(403, { error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (req.method === 'PUT') { if (steps[mail]?.status === 'verified' && !strong.has(req.headers.authorization)) return send(401, { error_code: 'insufficient_aal', msg: 'AAL2' }); if (body.password === (words[mail] || 'test')) return send(422, { error_code: 'same_password', msg: 'same' }); words[mail] = body.password; for (const k in passes) if (passes[k] === USERS[mail] && k !== req.headers.authorization) delete passes[k]; for (const k in renewals) if (renewals[k] === mail && k !== 'r' + req.headers.authorization.slice(7)) delete renewals[k]; }
      return send(200, person(mail));
    }
    if (url.pathname.startsWith('/auth/v1/factors')) {
      const auth = req.headers.authorization, mail = WHO(passes[auth]), [, , , , id, what] = url.pathname.split('/'); if (!mail) return send(403, { error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (req.method === 'DELETE') { if (steps[mail]?.status === 'verified' && !strong.has(auth)) return send(422, { error_code: 'insufficient_aal', msg: 'AAL2' }); await pg.query('delete from auth.mfa_factors where user_id = $1', [USERS[mail]]); delete steps[mail]; return send(200, { id }); }
      if (!id) { steps[mail] = { id: 'f' + ++n, factor_type: 'totp', status: 'unverified' }; return send(200, { id: steps[mail].id, type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="#fff" d="M0 0h9v9H0z"/><path d="M1 1h3v3H1zM5 1h1v2H5zM6 5h2v3H6zM1 6h2v2H1zM4 4h1v1H4z"/></svg>', secret: 'JBSWY3DPEHPK3PXPJBSWY3DP' } }); }
      if (what === 'challenge') return send(200, { id: 'c' + id });
      if (body.code !== '123456' || body.challenge_id !== 'c' + id || steps[mail]?.id !== id) return send(422, { error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      if (steps[mail].status !== 'verified') { steps[mail].status = 'verified'; await pg.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [USERS[mail]]); for (const k in renewals) if (renewals[k] === mail) delete renewals[k]; }
      const access = 'two' + ++n, refresh = 'rtwo' + n; passes['Bearer ' + access] = USERS[mail]; strong.add('Bearer ' + access); renewals[refresh] = mail;
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: person(mail) });
    }
    if (url.pathname === '/auth/v1/logout') return send(204);
    if (url.pathname.startsWith('/rest/')) {
      const USER = passes[req.headers.authorization], as = (role, who, sql, params) => ask(role, who, sql, params, strong.has(req.headers.authorization) ? 'aal2' : 'aal1');
      if (!USER) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      const call = url.pathname.match(/\/rpc\/((?:reminder|share)_\w+)$/)?.[1], names = { reminder_key: ['fresh'], reminder_device: ['endpoint', 'p256dh', 'auth_key'], reminder_device_off: ['endpoint'], reminder_list: ['items'], reminder_wants: ['shared', 'hide'], reminder_seen: [], share_view: ['seen'], share_me: ['name', 'face'], share_invite: ['make'], share_join: ['code'], share_answer: ['person', 'yes'], share_save: ['thing', 'kind', 'title', 'body', 'base'], share_with: ['thing', 'people'], share_leave: ['thing'], share_entries: ['ops'] }[call];
      if (names) { const given = names.filter(n => n in body), rows = await as('authenticated', USER, `select public.${call}(${given.map((n, i) => `${n} => $${i + 1}`)}) v`, given.map(n => (body[n] && typeof body[n] === 'object' ? JSON.stringify(body[n]) : body[n]))); return send(200, rows[0].v ?? null); }
      if (url.pathname.endsWith('/rpc/apply_ops')) { await as('authenticated', USER, 'select public.apply_ops($1)', [JSON.stringify(body.ops)]); return send(204); }
      return send(200, await as('authenticated', USER, 'select id, data, rev from public.records where rev > $1 order by rev limit $2', [url.searchParams.get('rev').slice(3), url.searchParams.get('limit')]));
    }
  } catch (e) { return send(400, { message: e.message }); }
  if (url.pathname === '/js/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(`export const SUPABASE_URL = 'http://localhost:${PORT}'; export const SUPABASE_KEY = 'test';`); }
  const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || !TYPES[path.extname(file)]) return send(404, {});
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}  (test@example.com / test)`));
