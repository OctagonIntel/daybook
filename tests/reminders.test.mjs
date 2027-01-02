import test from 'node:test';
import assert from 'node:assert/strict';
import { schedule, discreet } from '../public/js/remind-plan.js';
import { encrypt, sign, allowed, handle, goodPass } from '../supabase/functions/remind/index.ts';
import { database } from './stand-in.mjs';
import { slept, hours, usualTimes } from '../public/js/sleep.js';

const plan = { id: 'p1', title: 'Dentist', time: '10:00' };
const what = more => ({ plansOn: d => (d === '2027-01-02' ? [plan] : []), done: () => false, steps: [{ id: 's1', title: 'Enrol', date: '2027-01-05', done: '', goal: 'g1', goalName: 'Barista' }], rated: () => false, studied: () => false, trained: () => false, checked: () => false, name: 'Bao', ...more });
const go = (saved, more) => schedule({ today: '2027-01-01', now: new Date(2027, 0, 1, 12).getTime(), saved, what: what(more), days: 7 });
const ids = l => l.map(x => x.id);

test('only what is switched on, at the chosen time', () => {
  const l = go();
  assert.deepEqual(ids(l), ['morning:2027-01-02', 'plan:p1:2027-01-02', 'checkin:2027-01-03', 'step:s1', 'morning:2027-01-05']);
  assert.equal(new Date(l[1].at).getTime(), new Date(2027, 0, 2, 9, 50).getTime());
  const off = Object.fromEntries(['plans', 'morning', 'steps', 'checkin'].map(k => [k, { on: false }]));
  assert.deepEqual(go(off), []);
  assert.deepEqual(ids(go({ ...off, steps: { on: true, days: '3' } })), ['step:s1']);
  assert.equal(ids(go({ ...off, rate: { on: true } })).length, 7);
});
test('muted goals, quiet plans and finished things stay silent', () => {
  assert.ok(!ids(go({}, { muted: { g1: true } })).some(i => i.startsWith('step')));
  assert.ok(!ids(go({}, { plansOn: () => [{ ...plan, quiet: true }] })).some(i => i.startsWith('plan')));
  assert.ok(!ids(go({}, { done: () => true })).some(i => i.startsWith('plan')));
  assert.ok(!ids(go({ rate: { on: true } }, { rated: d => d === '2027-01-01' })).includes('rate:2027-01-01'));
});

const bytes = s => new Uint8Array(Buffer.from(s, 'base64url'));
test('messages are encrypted exactly as the standard describes (RFC 8291 example)', async () => {
  const pub = bytes('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', x: Buffer.from(pub.slice(1, 33)).toString('base64url'), y: Buffer.from(pub.slice(33)).toString('base64url') }, EC = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = { publicKey: await crypto.subtle.importKey('jwk', jwk, EC, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, EC, true, ['deriveBits']) };
  const out = await encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { pair, salt: bytes('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(Buffer.from(out).toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
async function keys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pair, public: Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url'), private: await crypto.subtle.exportKey('jwk', pair.privateKey), site: 'https://example.com' };
}
test('the sender signature checks out, and only push services are called', async () => {
  const k = await keys(), head = await sign('https://fcm.googleapis.com/fcm/send/x', k), [, a, b, c] = head.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k.pair.publicKey, bytes(c), new TextEncoder().encode(`${a}.${b}`)));
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://fcm.googleapis.com');
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.com/', 'https://fcm.googleapis.com.evil.com/', 'https://169.254.169.254/', 'https://evilpush.apple.com/', 'https://fcm.googleapis.com:8080/', 'nope']) assert.equal(allowed(bad), false, bad);
  for (const ok of ['https://web.push.apple.com/abc', 'https://wns2-par02p.notify.windows.com/w/?token=1', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(allowed(ok), ok);
  const sent = [], receiver = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), p256dh = Buffer.from(await crypto.subtle.exportKey('raw', receiver.publicKey)).toString('base64url');
  const m = { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg', keys: k, title: 'a', body: 'b', view: 'goals', tag: 't' };
  const res = await handle(new Request('https://x/', { method: 'POST', body: JSON.stringify({ messages: [{ ...m, endpoint: 'https://web.push.apple.com/abc' }, { ...m, endpoint: 'https://evil.com/' }] }) }), async u => { sent.push(u); return new Response('', { status: 201 }); }, async () => true);
  assert.deepEqual([(await res.json()).results, sent], [[201, 'refused'], ['https://web.push.apple.com/abc']]);
  assert.equal((await handle(new Request('https://x/', { method: 'POST', body: 'junk' }))).status, 400);
  // without a good pass nothing goes out, whatever else is right
  for (const pass of [undefined, '', 'x', 'a'.repeat(64), { a: 1 }]) assert.equal((await handle(new Request('https://x/', { method: 'POST', body: JSON.stringify({ pass, messages: [{ ...m, endpoint: 'https://web.push.apple.com/abc' }] }) }), async () => assert.fail('sent'), p => goodPass(p, async () => new Response('false')))).status, 403);
  assert.equal(await goodPass('a'.repeat(64), async () => new Response('true')), true); assert.equal(await goodPass('a'.repeat(64), async () => { throw new Error('offline'); }), false);
});

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
test('the database keeps reminders private, and sends each one once', async () => {
  const { as, pg } = await database([A, B]), call = (uid, sql, p, role = 'authenticated') => as(role, uid, sql, p);
  const key = JSON.stringify({ public: 'pub', private: { d: 'x' }, site: 'https://example.com' });
  await assert.rejects(call('', 'select public.reminder_key($1)', [key], 'anon'), /permission denied/);
  await assert.rejects(call('', 'select public.reminder_key($1)', [key]), /Not signed in/);
  assert.equal((await call(A, 'select public.reminder_key() k'))[0].k, null);
  assert.equal((await call(A, 'select public.reminder_key($1) k', [key]))[0].k, 'pub');
  assert.equal((await call(A, 'select public.reminder_key($1) k', [key.replace('"pub"', '"other"')]))[0].k, 'pub'); // the first stays
  for (const t of ['keys', 'devices', 'waiting']) await assert.rejects(call(A, `select * from reminders.${t}`), /permission denied/);
  await assert.rejects(call(A, 'select reminders.send_due()'), /permission denied/);
  await call(A, 'select public.reminder_device($1, $2, $3)', ['https://web.push.apple.com/a', 'p', 'k']);
  const soon = ms => new Date(Date.now() + ms).toISOString(), item = (id, at) => ({ id, at, title: 'T', body: 'B', view: 'goals' });
  await call(A, 'select public.reminder_list($1)', [JSON.stringify([item('one', soon(60000)), item('old', soon(-60000)), item('far', soon(864e5 * 90))])]);
  assert.deepEqual((await pg.query("select sealed.open(box) ->> 'id' as id from reminders.waiting")).rows, [{ id: 'one' }]);
  await call(B, 'select public.reminder_list($1)', ['[]']);
  await call(B, 'select public.reminder_device_off($1)', ['https://web.push.apple.com/a']);
  assert.equal((await pg.query('select 1 from reminders.waiting')).rows.length, 1);
  await pg.query("update reminders.waiting set at = now() - interval '1 second'");
  await call(A, 'select public.reminder_list($1)', ['[]']); // already due, so it still goes out
  await pg.query('select reminders.send_due()'); await pg.query('select reminders.send_due()');
  const sent = (await pg.query('select body from net.sent')).rows;
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].body.messages.length, sent[0].body.messages[0].tag], [1, 'one']);
  const pass = sent[0].body.pass, use = p => call('', 'select public.reminder_pass($1) ok', [p], 'anon').then(r => r[0].ok);
  assert.match(pass, /^[0-9a-f]{64}$/); assert.deepEqual([await use('0'.repeat(64)), await use(pass), await use(pass)], [false, true, false]); // once only
  await pg.query("insert into reminders.passes values ('old', now() - interval '6 minutes')"); assert.equal(await use('old'), false); await assert.rejects(call(A, 'select * from reminders.passes'), /permission denied/);
  await assert.rejects(call(A, 'select public.reminder_list($1)', ['{}']), /Invalid/);
});

test('sleep is counted across midnight, and your usual times are suggested', () => {
  assert.deepEqual([slept({ bed: '23:30', up: '07:10' }), slept({ bed: '01:00', up: '08:00' }), slept({ bed: '23:30' }), slept({ bed: '', up: '' }), slept(undefined)], [460, 420, null, null, null]);
  assert.deepEqual([hours(460), hours(480), hours(25)], ['7 h 40 min', '8 h', '25 min']);
  const d = (n, bed, up) => ({ date: `2027-01-0${n}`, bed, up });
  assert.deepEqual(usualTimes([d(1, '23:40', '07:00'), d(2, '00:20', '07:30'), d(3, '23:50', '07:10'), d(4, '', '')], '2027-01-05'), { bed: '23:50', up: '07:10' }); assert.deepEqual(usualTimes([], '2027-01-05'), { bed: '23:00', up: '07:00' });
});

test('every event, note and goal rings when you chose', () => {
  const quiet = Object.fromEntries(['morning', 'steps', 'checkin'].map(k => [k, { on: false }])), on = p => d => (d === '2027-01-10' ? [{ id: 'p', title: 'Trip', time: '10:00', ...p }] : []), when = l => l.map(x => [x.id, new Date(x.at).toString().slice(4, 21)]);
  const many = schedule({ today: '2027-01-01', now: new Date(2027, 0, 1, 12).getTime(), saved: quiet, what: what({ steps: [], plansOn: on({ bells: ['m30', 'm120', 'e1', 'd7'] }) }) });
  assert.deepEqual(when(many), [['soon:p:d7:2027-01-10', 'Jan 03 2027 09:00'], ['soon:p:e1:2027-01-10', 'Jan 09 2027 18:00'], ['soon:p:m120:2027-01-10', 'Jan 10 2027 08:00'], ['plan:p:2027-01-10', 'Jan 10 2027 09:30']]);
  assert.match(many[0].body, /^In 7 days/); assert.match(many[1].body, /^Tomorrow, 10:00/); assert.equal(new Set(ids(many)).size, 4);
  // Without a time there is nothing to count minutes to, so those are left out.
  const untimed = schedule({ today: '2027-01-01', now: new Date(2027, 0, 1, 12).getTime(), saved: quiet, what: what({ steps: [], plansOn: on({ time: '', bells: ['m30', 'd1'] }) }) }); assert.deepEqual(ids(untimed), ['soon:p:d1:2027-01-10']);
  // Birthdays come a week early, also when the day itself is further away than the list goes.
  const yearly = (saved, days) => schedule({ today: '2027-01-01', now: new Date(2027, 0, 1, 12).getTime(), saved: { ...quiet, ...saved }, days, what: what({ steps: [], plansOn: on({ time: '', repeat: 'yearly' }) }) });
  assert.deepEqual(when(yearly({}, 5)), [['soon:p:d7:2027-01-10', 'Jan 03 2027 09:00']]); assert.deepEqual(yearly({ ahead: { on: false } }, 30), []);
  const off = Object.fromEntries(['plans', 'morning', 'checkin'].map(k => [k, { on: false }]));
  assert.deepEqual(when(go(off, { steps: [{ id: 's', title: 'Enrol', date: '2027-01-05', goal: 'g', goalName: 'G', ahead: '3' }] })), [['step:s', 'Jan 02 2027 09:00']]);
  assert.deepEqual(when(go({ ...off, steps: { on: false } }, { notes: [{ id: 'n', title: 'Packing', date: '2027-01-05', bell: 'd1' }] })), [['note:n', 'Jan 04 2027 09:00']]);
  assert.deepEqual(when(go({ ...off, steps: { on: false }, cook: { on: true } }, { meals: d => (d === '2027-01-02' ? [{ title: 'Ramen' }] : []) })), [['cook:2027-01-02', 'Jan 02 2027 16:00']]);
});
test('with details hidden, no kind of reminder gives a name away', () => {
  for (const id of ['plan:a:x', 'soon:a:d1:x', 'note:a', 'cook:x', 'step:a', 'morning:x']) { const n = discreet({ id, title: 'Secret', body: 'Secret' }); assert.ok(!JSON.stringify(n).includes('Secret'), id); }
});