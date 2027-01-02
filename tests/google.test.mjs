import test from 'node:test';
import assert from 'node:assert/strict';
import { readCalendar, goodLink } from '../public/js/ics.js';
import * as fn from '../supabase/functions/google/index.ts';

const cal = (...events) => ['BEGIN:VCALENDAR', 'X-WR-TIMEZONE:Europe/Brussels', ...events.flatMap(e => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const see = (text, a = '2027-01-01', b = '2027-12-31', tz = 'Europe/Brussels') => readCalendar(text, a, b, tz), days = (rule, start = 'DTSTART;VALUE=DATE:20270104', more = []) => see(cal(['UID:1', 'SUMMARY:x', start, 'RRULE:' + rule, ...more])).map(e => e.date);

test('times land on this device’s clock, also across a clock change', () => {
  const one = ['UID:a', 'SUMMARY:Call', 'DTSTART:20270704T220000Z', 'DTEND:20270704T233000Z'];
  assert.deepEqual(see(cal(one)).map(({ date, time, end, days }) => [date, time, end, days]), [['2027-07-05', '00:00', '01:30', 1]]);
  const ny = ['UID:b', 'SUMMARY:Stand-up', 'DTSTART;TZID=America/New_York:20270310T090000', 'DTEND;TZID=America/New_York:20270310T093000', 'RRULE:FREQ=WEEKLY;COUNT=4'];
  assert.deepEqual(see(cal(ny)).map(e => [e.date, e.time]), [['2027-03-10', '15:00'], ['2027-03-17', '14:00'], ['2027-03-24', '14:00'], ['2027-03-31', '15:00']]);
});
test('whole days, several days and past midnight', () => {
  const t = see(cal(['UID:a', 'SUMMARY:Trip\\, with  comma', 'DTSTART;VALUE=DATE:20270208', 'DTEND;VALUE=DATE:20270213'], ['UID:b', 'SUMMARY:Party', 'DTSTART;TZID=Europe/Brussels:20270305T220000', 'DURATION:PT5H'], ['UID:c', 'SUMMARY:Late', 'DTSTART;TZID=Europe/Brussels:20270306T220000', 'DURATION:PT2H']));
  assert.deepEqual(t.map(e => [e.title, e.date, e.days, e.time, e.end]), [['Trip, with comma', '2027-02-08', 5, '', ''], ['Party', '2027-03-05', 2, '22:00', '03:00'], ['Late', '2027-03-06', 1, '22:00', '23:59']]);
  assert.equal(see(cal(['UID:a', 'SUMMARY:x', 'DTSTART;VALUE=DATE:20261228', 'DTEND;VALUE=DATE:20270103'])).length, 1); // began before, still going on
});
test('the ways Google repeats things', () => {
  assert.deepEqual(days('FREQ=DAILY;INTERVAL=3;COUNT=3'), ['2027-01-04', '2027-01-07', '2027-01-10']);
  assert.deepEqual(days('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270203'), ['2027-01-04', '2027-01-06', '2027-01-18', '2027-01-20', '2027-02-01', '2027-02-03']);
  assert.deepEqual(days('FREQ=MONTHLY;BYDAY=-1FR;COUNT=3'), ['2027-01-29', '2027-02-26', '2027-03-26']);
  assert.deepEqual(days('FREQ=MONTHLY;COUNT=3', 'DTSTART;VALUE=DATE:20270131'), ['2027-01-31', '2027-03-31', '2027-05-31']); // as Google does it
  assert.deepEqual(days('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2'), ['2027-01-29', '2027-02-26']);
  assert.deepEqual(days('FREQ=YEARLY', 'DTSTART;VALUE=DATE:19900517'), ['2027-05-17']);
  assert.deepEqual(days('FREQ=NONSENSE'), []);
});
test('skipped, moved and cancelled ones', () => {
  const base = ['UID:g', 'SUMMARY:Gym', 'DTSTART;TZID=Europe/Brussels:20270104T180000', 'DTEND;TZID=Europe/Brussels:20270104T190000', 'RRULE:FREQ=WEEKLY;UNTIL=20270201T170000Z', 'EXDATE;TZID=Europe/Brussels:20270111T180000'];
  const moved = ['UID:g', 'SUMMARY:Gym, later', 'RECURRENCE-ID;TZID=Europe/Brussels:20270118T180000', 'DTSTART;TZID=Europe/Brussels:20270119T200000', 'DTEND;TZID=Europe/Brussels:20270119T210000'], off = ['UID:g', 'STATUS:CANCELLED', 'RECURRENCE-ID;TZID=Europe/Brussels:20270125T180000', 'DTSTART;TZID=Europe/Brussels:20270125T180000'];
  assert.deepEqual(see(cal(base, moved, off)).map(e => `${e.date} ${e.time} ${e.title}`), ['2027-01-04 18:00 Gym', '2027-01-19 20:00 Gym, later', '2027-02-01 18:00 Gym']);
});
test('odd files do no harm, and a big one is quick', () => {
  assert.throws(() => see('<html>sign in</html>'), /doesn’t give a calendar/);
  assert.deepEqual(see(cal(['UID:z', 'SUMMARY:no start'], ['UID:y', 'DTSTART:rubbish'])), []);
  assert.equal(see(cal(['UID:t', 'SUMMARY:<img src=x onerror=alert(1)>', 'DTSTART;VALUE=DATE:20270104', 'BEGIN:VALARM', 'SUMMARY:alarm', 'END:VALARM']))[0].title, '<img src=x onerror=alert(1)>'); // plain text, and shown as such
  const t = performance.now(), many = cal(...Array.from({ length: 1500 }, (_, i) => [`UID:${i}`, 'SUMMARY:x', `DTSTART;TZID=Europe/Brussels:2019010${(i % 9) + 1}T100000`, 'DURATION:PT1H', i % 3 ? 'RRULE:FREQ=WEEKLY' : 'RRULE:FREQ=DAILY;COUNT=40']));
  assert.ok(see(many).length <= 4000); assert.ok(performance.now() - t < 9000);
});

const LINK = 'https://calendar.google.com/calendar/ical/someone%40gmail.com/private-0123456789abcdef0123456789abcdef/basic.ics';
test('only a private Google Calendar link is ever fetched', () => {
  for (const good of [goodLink, fn.goodLink]) {
    assert.equal(good(` ${LINK} `), LINK);
    for (const bad of ['', 'x', LINK.replace('https', 'http'), LINK.replace('calendar.google.com', 'calendar.google.com.evil.com'), LINK.replace('calendar.google.com', 'evil.com'), LINK.replace('calendar.google.com', 'a:b@calendar.google.com'), LINK.replace('.com/calendar', '.com:8443/calendar'), LINK + '?x=1', LINK + '#x', LINK.replace('/calendar/ical', '/calendar/../ical'), 'http://169.254.169.254/latest', 'file:///etc/passwd', LINK.replace(/private-[^/]+/, 'public')]) assert.equal(good(bad), '', bad);
  }
});
test('the helper on the server only works for someone signed in, and gives nothing away', async () => {
  const ask = (body, o = {}) => new Request('https://x/', { method: 'POST', body: JSON.stringify(body), headers: { Authorization: 'Bearer ' + 'a'.repeat(40) }, ...o }), never = async () => assert.fail('fetched');
  assert.equal((await fn.handle(ask({ link: LINK }), never, async () => false)).status, 401);
  assert.equal((await fn.handle(ask({ link: 'https://evil.com/' }), never, async () => true)).status, 400);
  assert.equal((await fn.handle(new Request('https://x/'), never)).status, 405);
  assert.equal((await fn.handle(ask({ link: 'x'.repeat(3000) }), never, async () => true)).status, 413);
  let how; const ok = await fn.handle(ask({ link: LINK }), async (u, o) => { how = [u, o.redirect]; return new Response('BEGIN:VCALENDAR'); }, async () => true);
  assert.deepEqual([ok.status, await ok.text(), how, ok.headers.get('Access-Control-Allow-Origin')], [200, 'BEGIN:VCALENDAR', [LINK, 'error'], 'https://octagonintel.github.io']);
  const gone = await fn.handle(ask({ link: LINK }), async () => new Response('secret page', { status: 404 }), async () => true); assert.equal(gone.status, 404); assert.ok(!(await gone.text()).includes('secret'));
  assert.equal((await fn.handle(ask({ link: LINK }), async () => new Response('x'.repeat(9e6)), async () => true)).status, 413);
  for (const p of [null, '', 'Bearer x', 'Basic ' + 'a'.repeat(40)]) assert.equal(await fn.known(p, never), false);
  assert.equal(await fn.known('Bearer ' + 'a'.repeat(40), async () => new Response('{}')), true); assert.equal(await fn.known('Bearer ' + 'a'.repeat(40), async () => new Response('{}', { status: 400 })), false);
});
