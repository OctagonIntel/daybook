// Sends notifications. The database calls this once a minute, but only when something is due, and passes
// everything needed along: who to send to, what to say, and the key pair made when reminders were switched on.
// Each call carries a pass that works once; without a good one nothing is sent. It holds no secrets: the key below is the public
// one that is also in the app, and can't read anything. Plain JavaScript, so the tests can run it too.
const PROJECT = 'https://ihltlqdlpqouadzsfjmt.supabase.co', PUBLIC_KEY = 'sb_publishable_Sq6kyvRAn0qOuWkIbWt3GA_uABoyN5A'; // change both for your own project
const text = new TextEncoder();
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const EC = { name: 'ECDH', namedCurve: 'P-256' };

// Only real push services, so this can't be used to call anything else.
const HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/];
export const allowed = endpoint => { try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && HOSTS.some(h => h.test(u.hostname)); } catch { return false; } };

async function derive(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
// RFC 8291: only the browser that subscribed can read the message. fixed is for checking against the RFC's example.
export async function encrypt(message, p256dh, auth, fixed) {
  const theirs = bytes(p256dh), pair = fixed?.pair || await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), salt = fixed?.salt || crypto.getRandomValues(new Uint8Array(16));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, pair.privateKey, 256));
  const ikm = await derive(bytes(auth), shared, join(text.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await derive(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await derive(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(text.encode(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}
// RFC 8292: proves to the push service who is sending.
export async function sign(endpoint, keys, now = Date.now()) {
  const part = o => b64(text.encode(JSON.stringify(o))), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: keys.site })}`;
  const key = await crypto.subtle.importKey('jwk', { ...keys.private, key_ops: ['sign'], ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(head)))}, k=${keys.public}`;
}
export async function goodPass(pass, ask = fetch) {
  if (typeof pass !== 'string' || !/^[0-9a-f]{64}$/.test(pass)) return false;
  try { const r = await ask(`${PROJECT}/rest/v1/rpc/reminder_pass`, { method: 'POST', headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) }); return r.ok && (await r.json()) === true; } catch { return false; }
}
export async function handle(req, send = fetch, check = goodPass) {
  if (req.method !== 'POST') return new Response('Nothing here', { status: 405 });
  const raw = await req.text();
  if (raw.length > 200000) return new Response('Too much', { status: 413 });
  let list, pass;
  try { ({ messages: list, pass } = JSON.parse(raw)); } catch { /* handled below */ }
  if (!Array.isArray(list) || list.length > 100) return new Response('Invalid', { status: 400 });
  if (!(await check(pass))) return new Response('Not allowed', { status: 403 });
  const results = await Promise.all(list.map(async m => {
    try {
      if (!allowed(m.endpoint)) return 'refused';
      const body = await encrypt(JSON.stringify({ title: m.title, body: m.body, view: m.view, tag: m.tag }), m.p256dh, m.auth);
      const res = await send(m.endpoint, { method: 'POST', redirect: 'error', headers: { Authorization: await sign(m.endpoint, m.keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'normal' }, body });
      return res.status;
    } catch { return 'failed'; }
  }));
  return new Response(JSON.stringify({ results }), { headers: { 'Content-Type': 'application/json' } });
}
if (globalThis.Deno?.serve) globalThis.Deno.serve(req => handle(req));
