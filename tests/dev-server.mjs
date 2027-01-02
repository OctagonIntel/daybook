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
const how = {}, moves = {}; // how and when each pass signed in, and new emails waiting for their links
const steps = {}, strong = new Set(); // two-step sign-in: the code is always 123456
async function pass(auth, mail, method, old) {
  passes[auth] = USERS[mail];
  const session = how[old]?.session_id || (await pg.query('insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id', [USERS[mail], agent])).rows[0].id;
  how[auth] = { session_id: session, amr: [...(how[old]?.amr || []), ...(method ? [{ method, timestamp: Math.floor(Date.now() / 1000) }] : [])] };
}
const renewedFrom = {}; let agent = '';
const person = m => ({ id: USERS[m], email: m, factors: steps[m] ? [steps[m]] : [] });
// Forgot password: the email's link is printed here instead of sent, and its code is always 12345678.

http.createServer(async (req, res) => {
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
  const url = new URL(req.url, 'http://x'); agent = req.headers['user-agent'] || '';
  const parts = [];
  for await (const c of req) parts.push(c);
  const raw = Buffer.concat(parts);
  const body = raw.length && req.headers['content-type'] === 'application/json' ? JSON.parse(raw) : {};
  try {
    if (url.pathname === '/auth/v1/token') {
      const ok = url.searchParams.get('grant_type') === 'password' ? body.password === (words[body.email] || 'test') && USERS[body.email] && body.email : renewals[body.refresh_token];
      // Like the real service: no new pass once that device was signed out or the account is gone.
      const was = how[renewedFrom[body.refresh_token]]?.session_id; if (ok && (!USERS[ok] || (was && !(await pg.query('select 1 from auth.sessions where id = $1', [was])).rows.length))) return send(400, { error_code: 'session_not_found', msg: 'gone' });
      if (!ok) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      const access = 'access' + ++n, refresh = 'refresh' + n; const again = url.searchParams.get('grant_type') !== 'password'; await pass('Bearer ' + access, ok, again ? '' : 'password', again && renewedFrom[body.refresh_token]); renewals[refresh] = ok; renewedFrom[refresh] = 'Bearer ' + access;
      if (url.searchParams.get('grant_type') !== 'password') { if (steps[ok]?.status === 'verified') strong.add('Bearer ' + access); }
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: person(ok) });
    }
    if (url.pathname === '/auth/v1/recover') {
      if (USERS[body.email]) { mails[body.email] = true; const access = 'reset' + ++n; await pass('Bearer ' + access, body.email, 'otp'); renewals['r' + access] = body.email; console.log(`${url.searchParams.get('redirect_to')}#access_token=${access}&refresh_token=r${access}&expires_in=3600&type=recovery`); }
      return send(200, {});
    }
    if (url.pathname === '/auth/v1/verify') {
      if (body.type !== 'recovery' || body.token !== '12345678' || !mails[body.email]) return send(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      delete mails[body.email]; const access = 'code' + ++n; await pass('Bearer ' + access, body.email, 'otp'); renewals['r' + access] = body.email;
      return send(200, { access_token: access, refresh_token: 'r' + access, expires_in: 3600, user: person(body.email) });
    }
    if (url.pathname === '/auth/v1/user') {
      const mail = WHO(passes[req.headers.authorization]); if (!mail) return send(403, { error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (req.method === 'PUT') { if (steps[mail]?.status === 'verified' && !strong.has(req.headers.authorization)) return send(401, { error_code: 'insufficient_aal', msg: 'AAL2' }); if (body.email) { if (USERS[body.email]) return send(422, { error_code: 'email_exists', msg: 'taken' }); moves[body.email] = mail; console.log('open /moved?to=' + body.email); return send(200, { ...person(mail), new_email: body.email }); } if (body.password === (words[mail] || 'test')) return send(422, { error_code: 'same_password', msg: 'same' }); words[mail] = body.password; for (const k in passes) if (passes[k] === USERS[mail] && k !== req.headers.authorization) delete passes[k]; for (const k in renewals) if (renewals[k] === mail && k !== 'r' + req.headers.authorization.slice(7)) delete renewals[k]; }
      return send(200, person(mail));
    }
    if (url.pathname.startsWith('/auth/v1/factors')) {
      const auth = req.headers.authorization, mail = WHO(passes[auth]), [, , , , id, what] = url.pathname.split('/'); if (!mail) return send(403, { error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (req.method === 'DELETE') { if (steps[mail]?.status === 'verified' && !strong.has(auth)) return send(422, { error_code: 'insufficient_aal', msg: 'AAL2' }); await pg.query('delete from auth.mfa_factors where user_id = $1', [USERS[mail]]); delete steps[mail]; return send(200, { id }); }
      if (!id) { steps[mail] = { id: 'f' + ++n, factor_type: 'totp', status: 'unverified' }; return send(200, { id: steps[mail].id, type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="#fff" d="M0 0h9v9H0z"/><path d="M1 1h3v3H1zM5 1h1v2H5zM6 5h2v3H6zM1 6h2v2H1zM4 4h1v1H4z"/></svg>', secret: 'JBSWY3DPEHPK3PXPJBSWY3DP' } }); }
      if (what === 'challenge') return send(200, { id: 'c' + id });
      if (body.code !== '123456' || body.challenge_id !== 'c' + id || steps[mail]?.id !== id) return send(422, { error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      if (steps[mail].status !== 'verified') { steps[mail].status = 'verified'; await pg.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [USERS[mail]]); for (const k in renewals) if (renewals[k] === mail) delete renewals[k]; }
      const access = 'two' + ++n, refresh = 'rtwo' + n; await pass('Bearer ' + access, mail, 'totp', auth); renewedFrom[refresh] = 'Bearer ' + access; strong.add('Bearer ' + access); renewals[refresh] = mail;
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: person(mail) });
    }
    if (url.pathname === '/auth/v1/logout') { const mine = how[req.headers.authorization]?.session_id, who = passes[req.headers.authorization]; if (who) await pg.query(url.searchParams.get('scope') === 'others' ? 'delete from auth.sessions where user_id = $2 and id <> $1' : 'delete from auth.sessions where user_id = $2 and id = $1', [mine, who]); return send(204); }
    // Stands for opening both links after asking for another email.
    if (url.pathname === '/moved') { const to = url.searchParams.get('to'), from = moves[to]; if (!from) return send(404, {}); USERS[to] = USERS[from]; delete USERS[from]; if (words[from]) words[to] = words[from]; if (steps[from]) { steps[to] = steps[from]; delete steps[from]; } for (const k in renewals) if (renewals[k] === from) renewals[k] = to; const access = 'moved' + ++n; await pass('Bearer ' + access, to, 'otp'); return send(200, { hash: `#access_token=${access}&refresh_token=x&expires_in=3600&type=email_change` }); }
    // Stands for the helper that fetches a Google calendar: a few made-up events around today. A link with "gone" in it stopped working.
    if (url.pathname === '/functions/v1/google') {
      if (!passes[req.headers.authorization]) return send(401, { message: 'Not signed in' }); if (/gone/.test(body.link)) return send(404, { message: 'Google didn’t give the calendar' });
      const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), event = (id, name, ...lines) => ['BEGIN:VEVENT', `UID:${id}@example.com`, `SUMMARY:${name}`, ...lines, 'END:VEVENT'];
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(['BEGIN:VCALENDAR', 'VERSION:2.0', ...event('a', 'Team lunch', `DTSTART:${day(0)}T120000`, `DTEND:${day(0)}T130000`, 'LOCATION:Noodle bar'), ...event('b', 'Conference', `DTSTART;VALUE=DATE:${day(2)}`, `DTEND;VALUE=DATE:${day(5)}`), ...event('c', 'Standup', `DTSTART:${day(1)}T090000`, `DTEND:${day(1)}T091500`, 'RRULE:FREQ=DAILY;COUNT=5'), 'END:VCALENDAR', ''].join('\r\n'));
    }
    if (url.pathname.startsWith('/rest/')) {
      const USER = passes[req.headers.authorization], as = (role, who, sql, params) => ask(role, who, sql, params, strong.has(req.headers.authorization) ? 'aal2' : 'aal1', how[req.headers.authorization]);
      if (!USER) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      const call = url.pathname.match(/\/rpc\/((?:reminder|share|account)_\w+)$/)?.[1], names = { reminder_key: ['fresh'], reminder_device: ['endpoint', 'p256dh', 'auth_key'], reminder_device_off: ['endpoint'], reminder_list: ['items'], reminder_wants: ['shared', 'hide'], reminder_seen: [], share_view: ['seen'], share_me: ['name', 'face'], share_invite: ['make'], share_join: ['code'], share_answer: ['person', 'yes'], share_save: ['thing', 'kind', 'title', 'body', 'base'], share_with: ['thing', 'people'], share_leave: ['thing'], share_entries: ['ops'], share_picture: ['thing', 'id', 'picture'], share_pictures: ['thing', 'ids'], account_delete: [], account_empty: [], account_view: [], account_device_out: ['device'], account_spare: ['make'], account_use_spare: ['code'] }[call];
      if (names) { const given = names.filter(n => n in body), rows = await as('authenticated', USER, `select public.${call}(${given.map((n, i) => `${n} => $${i + 1}`)}) v`, given.map(n => (body[n] && typeof body[n] === 'object' ? JSON.stringify(body[n]) : body[n]))); if (call === 'account_use_spare' && rows[0].v === 'ok') delete steps[WHO(USER)]; if (call === 'account_delete') { delete USERS[WHO(USER)]; } return send(200, rows[0].v || null); }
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
