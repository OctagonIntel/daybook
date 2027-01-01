// Try the app without Supabase: npm run dev, then sign in with test@example.com / test. Nothing is kept.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { database } from './stand-in.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const PORT = 8421, USER = '00000000-0000-0000-0000-00000000000a';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const { as } = await database([USER]);
const files = new Map();
let n = 0, access = '', refresh = '';

http.createServer(async (req, res) => {
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
  const url = new URL(req.url, 'http://x');
  const parts = [];
  for await (const c of req) parts.push(c);
  const raw = Buffer.concat(parts);
  const body = raw.length && req.headers['content-type'] === 'application/json' ? JSON.parse(raw) : {};
  try {
    if (url.pathname.startsWith('/storage/')) {
      if (req.headers.authorization !== 'Bearer ' + access) return send(400, { statusCode: '403', message: 'jwt expired' });
      const name = url.pathname.replace(/^\/storage\/v1\/object\/(authenticated\/)?vault\/?/, '');
      if (req.method === 'DELETE') { body.prefixes.forEach(p => files.delete(p)); return send(200, []); }
      if (req.method === 'POST') { files.set(name, raw); return send(200, { Key: name }); }
      if (!files.has(name)) return send(400, { statusCode: '404', message: 'Object not found' });
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      return res.end(files.get(name));
    }
    if (url.pathname === '/auth/v1/token') {
      const ok = url.searchParams.get('grant_type') === 'password' ? body.email === 'test@example.com' && body.password === 'test' : body.refresh_token === refresh;
      if (!ok) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      access = 'access' + ++n; refresh = 'refresh' + n;
      return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, user: { id: USER, email: 'test@example.com' } });
    }
    if (url.pathname === '/auth/v1/logout') return send(204);
    if (url.pathname.startsWith('/rest/')) {
      if (req.headers.authorization !== 'Bearer ' + access) return send(401, { code: 'PGRST301', message: 'JWT expired' });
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
