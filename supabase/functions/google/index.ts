// Fetches someone's Google Calendar through its private link and hands it straight back. A browser isn't allowed to do that itself.
// Only for people signed in to Little Dumpling, and only for that one kind of link. Nothing is kept or written to a log, and it holds
// no secrets: the key below is the public one that is also in the app. Plain JavaScript, so the tests can run it too.
const PROJECT = 'https://ihltlqdlpqouadzsfjmt.supabase.co', PUBLIC_KEY = 'sb_publishable_Sq6kyvRAn0qOuWkIbWt3GA_uABoyN5A', SITE = 'https://octagonintel.github.io'; // change all three for your own project
const MOST = 8e6;
// The same rule as goodLink() in public/js/ics.js.
export const goodLink = s => { try { const u = new URL(String(s).trim()); return u.protocol === 'https:' && u.hostname === 'calendar.google.com' && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/calendar\/ical\/[^/]{3,300}\/private-[0-9a-z]{10,100}\/basic\.ics$/i.test(u.pathname) ? u.href : ''; } catch { return ''; } };
// Asks the database who this is, so signing out, a lost device and two-step sign-in all count here too.
export async function known(pass, ask = fetch) {
  if (!/^Bearer [\w.~+/=-]{20,4000}$/.test(pass || '')) return false;
  try { const r = await ask(`${PROJECT}/rest/v1/rpc/account_view`, { method: 'POST', headers: { apikey: PUBLIC_KEY, Authorization: pass, 'Content-Type': 'application/json' }, body: '{}' }); await r.body?.cancel(); return r.ok; } catch { return false; }
}
async function upTo(res, most) {
  const parts = []; let size = 0;
  for await (const p of res.body) { size += p.length; if (size > most) throw new Error('big'); parts.push(p); }
  const all = new Uint8Array(size); let i = 0; for (const p of parts) { all.set(p, i); i += p.length; } return all;
}
export async function handle(req, get = fetch, check = known) {
  const cors = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const say = (status, message) => new Response(JSON.stringify({ message }), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return say(405, 'Nothing here');
  const raw = await req.text(); if (raw.length > 2000) return say(413, 'Too much');
  let link = ''; try { link = goodLink(JSON.parse(raw).link); } catch { /* handled below */ }
  if (!(await check(req.headers.get('Authorization')))) return say(401, 'Not signed in');
  if (!link) return say(400, 'That isn’t a private Google Calendar link');
  try {
    const res = await get(link, { redirect: 'error', signal: AbortSignal.timeout(20000), headers: { Accept: 'text/calendar' } });
    if (!res.ok) { await res.body?.cancel(); return say([401, 403, 404, 410].includes(res.status) ? 404 : 502, 'Google didn’t give the calendar'); }
    return new Response(await upTo(res, MOST), { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } });
  } catch (e) { return e.message === 'big' ? say(413, 'That calendar is too big') : say(502, 'Google couldn’t be reached'); }
}
if (globalThis.Deno?.serve) globalThis.Deno.serve(req => handle(req));
