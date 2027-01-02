import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './stand-in.mjs';

const id = n => `00000000-0000-0000-0000-0000000000${n}`, [A, B, C] = ['0a', '0b', '0c'].map(id), NOTE = id('11'), LIST = id('12');
const { as, pg } = await database([A, B, C]);
const call = async (uid, name, ...args) => (await as('authenticated', uid, `select public.${name}(${args.map((_, i) => '$' + (i + 1)).join()}) v`, args))[0]?.v;
const share = (uid, name, ...args) => call(uid, 'share_' + name, ...args), entries = (uid, ...ops) => share(uid, 'entries', JSON.stringify(ops));
const waiting = async uid => (await pg.query(`select sealed.open(box) o, extract(epoch from at - now())::int s from reminders.waiting where user_id = $1 and nudge order by at`, [uid])).rows.map(r => ({ ...r.o, s: r.s }));
const person = async (uid, name) => (await share(uid, 'view')).people.find(p => p.name === name).id;
const clear = () => pg.query('delete from reminders.waiting; ').then(() => pg.query('delete from reminders.nudged'));
for (const [u, n] of [[A, 'Ana'], [B, 'Ben'], [C, 'Cy']]) {
  await share(u, 'me', n, 'happy');
  await call(u, 'reminder_key', JSON.stringify({ public: 'pub', private: { d: 'x' }, site: 'https://example.com' }));
}
for (const [u, n] of [[A, 'a'], [B, 'b']]) { await call(u, 'reminder_device', `https://web.push.apple.com/${n}`, 'p', 'k'); await call(u, 'reminder_wants', true, false); }

test('connecting tells the right person, and only those who asked to be told', async () => {
  await share(B, 'join', (await share(A, 'invite', true)).code);
  assert.deepEqual((await waiting(A)).map(w => [w.title, w.view]), [['Ben used your code', 'shared']]); assert.deepEqual(await waiting(B), []);
  await share(A, 'answer', await person(A, 'Ben'), true); await share(A, 'answer', await person(A, 'Ben'), true);
  assert.deepEqual((await waiting(B)).map(w => w.title), ['Ana said yes']);
  await share(C, 'join', (await share(A, 'invite', true)).code); await share(A, 'answer', await person(A, 'Cy'), true);
  assert.deepEqual(await waiting(C), []); // never switched them on
});
test('a burst of changes is one nudge, and never for your own', async () => {
  await clear();
  await share(A, 'save', LIST, 'list', 'Groceries', '', 0); await share(A, 'with', LIST, JSON.stringify([await person(A, 'Ben'), await person(A, 'Cy')]));
  assert.deepEqual((await waiting(B)).map(w => [w.id, w.title, w.body]), [['shared:' + LIST, 'Groceries', 'Ana shared this with you']]);
  await clear();
  await entries(B, { thing: LIST, id: '1', text: 'Milk' }, { thing: LIST, id: '2', text: 'Eggs' }); await entries(B, { thing: LIST, id: '3', text: 'Rice' });
  const [w, ...more] = await waiting(A); assert.deepEqual([w.title, w.body, more.length], ['Groceries', 'Ben added to this list', 0]); assert.ok(w.s > 100 && w.s <= 120);
  assert.deepEqual(await waiting(B), []);
  const t = (await share(A, 'view')).things[0]; assert.equal(t.edited, 'Ben'); assert.equal(t.rev, 1); // seen as changed, without clashing with a rename
});
test('ticking, removing and repeating stay silent', async () => {
  await clear(); await entries(B, { thing: LIST, id: '1', got: true }, { thing: LIST, id: '2', gone: true }, { thing: LIST, id: '3', text: 'Rice' });
  await entries(C, { thing: id('99'), id: 'x', text: 'Nope' }); assert.deepEqual(await waiting(A), []);
});
test('the same thing stays quiet for half an hour, and your own reminder list doesn’t wipe a nudge', async () => {
  await clear(); await entries(B, { thing: LIST, id: '4', text: 'Tea' });
  await call(A, 'reminder_list', JSON.stringify([{ id: 'plan:x', at: new Date(Date.now() + 6e5).toISOString(), title: 'T', body: 'B', view: 'calendar' }])); await call(A, 'reminder_list', '[]');
  assert.equal((await waiting(A)).length, 1);
  await pg.query(`update reminders.waiting set at = now() - interval '1 second'`); await pg.query(`update reminders.nudged set at = now() - interval '1 second'`); await pg.query('select reminders.send_due()');
  const sent = (await pg.query('select body from net.sent')).rows; assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body.messages.map(m => [m.endpoint, m.title, m.tag]), [['https://web.push.apple.com/a', 'Groceries', 'shared:' + LIST]]);
  await entries(B, { thing: LIST, id: '5', text: 'Jam' }); const [w] = await waiting(A); assert.ok(w.s > 1700 && w.s <= 1800, String(w.s));
});
test('having looked cancels it, and the next one isn’t held back', async () => {
  await call(B, 'reminder_seen'); assert.equal((await waiting(A)).length, 1);
  await call(A, 'reminder_seen'); assert.equal((await waiting(A)).length, 0);
  await entries(B, { thing: LIST, id: '6', text: 'Figs' }); assert.ok((await waiting(A))[0].s <= 120);
});
test('hiding details names nobody and nothing', async () => {
  await call(A, 'reminder_wants', true, true); assert.deepEqual(await waiting(A), []); // the old wording is gone
  await entries(B, { thing: LIST, id: '7', text: 'Nuts' }); const said = JSON.stringify(await waiting(A));
  assert.match(said, /Something shared has news/); assert.doesNotMatch(said, /Ben|Groceries|Nuts/);
  await call(A, 'reminder_wants', false, false); await entries(B, { thing: LIST, id: '8', text: 'Oats' }); assert.deepEqual(await waiting(A), []);
  await call(A, 'reminder_wants', true, false);
});
test('losing access takes the waiting nudge away', async () => {
  await share(A, 'save', NOTE, 'note', 'Trip', 'x', 0); await share(A, 'with', NOTE, JSON.stringify([await person(A, 'Ben')])); await clear();
  const change = async body => share(A, 'save', NOTE, 'note', 'Trip', body, (await share(A, 'view')).things.find(t => t.id === NOTE).rev);
  await change('y'); assert.deepEqual((await waiting(B)).map(w => w.body), ['Ana changed this note']);
  assert.equal(await share(B, 'save', NOTE, 'note', 'Trip', 'late', 1), 0); // a save that didn't go through tells nobody
  await share(A, 'with', NOTE, '[]'); assert.deepEqual(await waiting(B), []);
  await share(A, 'with', NOTE, JSON.stringify([await person(A, 'Ben')])); assert.equal((await waiting(B)).length, 1);
  await share(A, 'leave', NOTE); assert.deepEqual(await waiting(B), []);
  await entries(A, { thing: LIST, id: '9', text: 'Soup' }); assert.equal((await waiting(B)).length, 1);
  await share(A, 'answer', await person(A, 'Ben'), false); assert.deepEqual(await waiting(B), []);
});
test('none of it can be reached or faked from outside', async () => {
  for (const sql of ['select * from reminders.wants', 'select * from reminders.nudged', `select reminders.nudge('${B}', 'x', 'x', 'x', '0')`, `select sharing.tell('${B}', 'x', 'x', 'x', '0')`, `select sharing.tell_all('${LIST}', '${B}', 'x')`]) await assert.rejects(as('authenticated', A, sql), /permission denied/);
  for (const sql of ['select public.reminder_wants(true, true)', 'select public.reminder_seen()']) await assert.rejects(as('anon', '', sql), /permission denied/);
  await assert.rejects(as('authenticated', '', 'select public.reminder_wants(true, true)'), /Not signed in/);
});
test('sharing still works where reminders were never set up', async () => {
  await pg.exec('drop schema reminders cascade'); await entries(A, { thing: LIST, id: '10', text: 'Salt' }); await share(A, 'leave', LIST);
  assert.deepEqual((await share(A, 'view')).things, []);
});
