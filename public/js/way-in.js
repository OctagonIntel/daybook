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
  const kind = { recovery: 'reset', email_change: 'email' }[q.get('type')];
  if (kind && q.get('access_token')) return { kind, access: q.get('access_token'), refresh: q.get('refresh_token') || '', expires: Number(q.get('expires_in')) || 3600 };
  if (/other email/.test(q.get('message') || '')) return { kind: 'half' }; // a new address is confirmed from both mailboxes
  return q.get('error_code') || q.get('error') ? { failed: true } : null;
}
// What to call a device, from how its browser introduces itself.
export function deviceName(agent) {
  const a = String(agent || ''), first = list => list.find(([r]) => r.test(a))?.[1];
  const what = first([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android.*Mobile/, 'Android phone'], [/Android/, 'Android tablet'], [/Windows/, 'Windows computer'], [/CrOS/, 'Chromebook'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux computer']]);
  const how = first([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
  return [what || 'A device', how].filter(Boolean).join(', ');
}
