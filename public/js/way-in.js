// Small checks for resetting a password. No screen here, so the tests can run it.
export const LONG = 12;
// What a password still misses, in words. The server has the last say; this only saves a wasted try.
export function missing(p) {
  const need = [[/[a-z]/, 'a small letter'], [/[A-Z]/, 'a capital'], [/\d/, 'a number'], [/[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/, 'a symbol, like ! or ?']].filter(([r]) => !r.test(p)).map(([, w]) => w);
  if ([...p].length < LONG) need.unshift(`at least ${LONG} characters`);
  return need.length > 1 ? `${need.slice(0, -1).join(', ')} and ${need.at(-1)}` : need[0] || '';
}
// The link from the email brings a short-lived pass behind the #. Take it out of the address before anything else happens.
export function passIn(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  if (q.get('type') === 'recovery' && q.get('access_token')) return { access: q.get('access_token'), refresh: q.get('refresh_token') || '', expires: Number(q.get('expires_in')) || 3600 };
  return q.get('error_code') || q.get('error') ? { failed: true } : null;
}
