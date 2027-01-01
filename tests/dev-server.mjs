// Try the app without Supabase: npm run dev, then sign in with test@example.com / test. Nothing is kept.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { database } from './stand-in.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const PORT = Number(process.env.PORT) || 8421, USER = '00000000-0000-0000-0000-00000000000a';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const { as } = await database([USER]);
let n = 0, access = '', refresh = '';

http.createServer(async (req, res) => {
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
  const url = new URL(req.url, 'http://x');
  const parts = [];
  for await (const c of req) parts.push(c);
  const raw = Buffer.concat(parts);
  const body = raw.length && req.headers['content-type'] === 'application/json' ? JSON.parse(raw) : {};
  try {
    if (url.pathname === '/auth/v1/token') {
      const ok = url.searchParams.get('grant_type') === 'password' ? body.email === 'test@example.com' && body.password === 'test' : body.refresh_token === refresh;
      if (!ok) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      access = 'access' + ++n; refresh = 'refresh' + n;
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: { id: USER, email: 'test@example.com' } });
    }
    if (url.pathname === '/auth/v1/logout') return send(204);
    if (url.pathname.startsWith('/rest/')) {
      if (req.headers.authorization !== 'Bearer ' + access) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      const call = url.pathname.match(/\/rpc\/(reminder_\w+)$/)?.[1], names = { reminder_key: ['fresh'], reminder_device: ['endpoint', 'p256dh', 'auth_key'], reminder_device_off: ['endpoint'], reminder_list: ['items'] }[call];
      if (names) { const given = names.filter(n => n in body), rows = await as('authenticated', USER, `select public.${call}(${given.map((n, i) => `${n} => $${i + 1}`)}) v`, given.map(n => (typeof body[n] === 'object' ? JSON.stringify(body[n]) : body[n]))); return send(200, rows[0].v || null); }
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
