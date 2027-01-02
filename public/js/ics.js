// Reads a calendar file (.ics, what Google's private link gives) and works out what falls on which day. No screen here, so the tests can run it.
// It comes from outside: everything is treated as plain text, and there are limits on how much gets through.
const DAY = 864e5, WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const num = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY), str = n => new Date(n * DAY).toISOString().slice(0, 10), from = s => Math.floor(Date.parse(s + 'T00:00:00Z') / DAY);
const parts = n => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }, dow = n => (((n + 4) % 7) + 7) % 7, last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const two = n => String(n).padStart(2, '0');

const clocks = new Map();
function clock(tz) {
  if (!clocks.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); } catch { /* not a zone this device knows: read it as local time */ } clocks.set(tz, f); }
  return clocks.get(tz);
}
const wall = (f, ms) => { const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
// A day number and minutes on a clock in some zone, as a moment in time.
function moment(n, min, tz) {
  const plain = n * DAY + min * 6e4; if (tz === 'UTC') return plain;
  const f = tz && clock(tz); if (!f) { const [y, m, d] = parts(n); return new Date(y, m - 1, d, 0, min).getTime(); }
  const once = plain - (wall(f, plain) - plain); return plain - (wall(f, once) - once);
}
// A moment, as day number and minutes on this device's clock (or the one given, for the tests).
function here(ms, tz) { if (tz) { const w = wall(clock(tz), ms); return [Math.floor(w / DAY), (w % DAY) / 6e4]; } const d = new Date(ms); return [num(d.getFullYear(), d.getMonth() + 1, d.getDate()), d.getHours() * 60 + d.getMinutes()]; }

const unfold = text => text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), plain = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim();
function line(l) { let quoted = false, i = 0; for (; i < l.length; i++) { if (l[i] === '"') quoted = !quoted; else if (l[i] === ':' && !quoted) break; } const [name, ...ps] = l.slice(0, i).split(';'); return { name: name.toUpperCase(), ps: Object.fromEntries(ps.map(p => { const [k, ...v] = p.split('='); return [k.toUpperCase(), v.join('=').replace(/"/g, '')]; })), value: l.slice(i + 1) }; }
function when(value, ps, zone) { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value.trim()); if (!m) return null; return { n: num(+m[1], +m[2], +m[3]), min: m[4] === undefined ? -1 : +m[4] * 60 + +m[5], tz: m[7] ? 'UTC' : ps.TZID || zone }; }
const lasts = s => { const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(s.trim()); return m ? ((+m[1] || 0) * 7 + (+m[2] || 0)) * 1440 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
// Short, steady names: what Google calls an event can be very long.
const short = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { a = (a * 33) ^ s.charCodeAt(i); b = (b * 31) ^ s.charCodeAt(i); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

function rule(text) {
  const r = Object.fromEntries(text.split(';').map(p => p.split('='))), list = (k, f) => (r[k] ? r[k].split(',').map(f).filter(x => x !== null) : []);
  return { freq: r.FREQ, every: Math.max(1, parseInt(r.INTERVAL, 10) || 1), count: parseInt(r.COUNT, 10) || 0, until: r.UNTIL || '', wk: Math.max(0, WD.indexOf(r.WKST || 'MO')), days: list('BYDAY', x => { const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x); return m ? [Number(m[1]) || 0, WD.indexOf(m[2])] : null; }), dates: list('BYMONTHDAY', Number), months: list('BYMONTH', Number), pos: list('BYSETPOS', Number) };
}
// The days a repeating event starts on, up to "end". Goes through it stretch by stretch: a day, a week, a month or a year at a time.
function starts(s, r, end, tz) {
  const out = [], [y0, m0, d0] = parts(s.n), until = r.until && when(r.until, {}, tz), stop = until && (until.min < 0 ? until.n : 0), after = until && until.min >= 0 && s.min >= 0 ? moment(until.n, until.min, until.tz) : 0, lastDay = until && !after ? (stop || until.n) : Infinity;
  const inMonth = (y, m) => { const n = last(y, m), first = num(y, m, 1); if (r.days.length) { let l = []; for (const [nth, w] of r.days) { const all = []; for (let d = 0; d < n; d++) if (dow(first + d) === w) all.push(first + d); l.push(...(nth ? [all[nth > 0 ? nth - 1 : all.length + nth]].filter(Boolean) : all)); } if (r.dates.length) l = l.filter(x => r.dates.some(d => x === first + (d > 0 ? d - 1 : n + d))); return l; } return (r.dates.length ? r.dates : [d0]).map(d => (d > 0 ? d : n + d + 1)).filter(d => d >= 1 && d <= n).map(d => first + d - 1); };
  const weekOf = n => n - ((dow(n) - r.wk + 7) % 7);
  for (let i = 0; i < 20000; i++) {
    let set; const k = i * r.every;
    if (r.freq === 'DAILY') { const n = s.n + k; if (n > end) break; set = (!r.days.length || r.days.some(([, w]) => w === dow(n))) && (!r.months.length || r.months.includes(parts(n)[1])) ? [n] : []; }
    else if (r.freq === 'WEEKLY') { const w = weekOf(s.n) + k * 7; if (w > end) break; set = (r.days.length ? r.days.map(([, d]) => w + ((d - r.wk + 7) % 7)) : [w + ((dow(s.n) - r.wk + 7) % 7)]).filter(n => !r.months.length || r.months.includes(parts(n)[1])); }
    else if (r.freq === 'MONTHLY') { const t = y0 * 12 + m0 - 1 + k, y = Math.floor(t / 12), m = (t % 12) + 1; if (num(y, m, 1) > end) break; set = r.months.length && !r.months.includes(m) ? [] : inMonth(y, m); }
    else if (r.freq === 'YEARLY') { const y = y0 + k; if (num(y, 1, 1) > end) break; set = (r.months.length ? r.months : [m0]).flatMap(m => inMonth(y, m)); }
    else break;
    set = [...new Set(set)].sort((a, b) => a - b); if (r.pos.length) set = r.pos.map(p => set[p > 0 ? p - 1 : set.length + p]).filter(n => n !== undefined).sort((a, b) => a - b);
    for (const n of set) { if (n < s.n) continue; if (n > lastDay || (after && moment(n, s.min, s.tz) > after) || n > end) return out; out.push(n); if (r.count && out.length >= r.count) return out; }
  }
  return out;
}

// a and b: the first and last day to look at. Gives [{ id, title, date, time, end, days, place }], oldest first.
export function readCalendar(text, a, b, device = '') {
  if (!/BEGIN:VCALENDAR/i.test(String(text).slice(0, 200))) throw new Error('That link doesn’t give a calendar.');
  const A = from(a), B = from(b), events = [], out = []; let zone = '', cur = null, depth = 0;
  for (const raw of unfold(String(text))) {
    const { name, ps, value } = line(raw);
    if (name === 'BEGIN') { if (value === 'VEVENT') { cur = { ex: [], more: [] }; depth = 0; } else if (cur) depth++; continue; }
    if (name === 'END') { if (value === 'VEVENT' && cur) { if (cur.start) events.push(cur); cur = null; } else if (depth) depth--; continue; }
    if (!cur) { if (name === 'X-WR-TIMEZONE') zone = value.trim(); continue; }
    if (depth) continue; // alarms and the like
    if (name === 'UID') cur.uid = value.trim(); else if (name === 'SUMMARY') cur.title = plain(value).slice(0, 120); else if (name === 'LOCATION') cur.place = plain(value).slice(0, 120); else if (name === 'STATUS') cur.off = value.trim() === 'CANCELLED';
    else if (name === 'DTSTART') cur.start = when(value, ps, zone); else if (name === 'DTEND') cur.end = when(value, ps, zone); else if (name === 'DURATION') cur.long = lasts(value); else if (name === 'RRULE') cur.rule = rule(value.trim());
    else if (name === 'RECURRENCE-ID') cur.of = when(value, ps, zone); else if (name === 'EXDATE') cur.ex.push(...value.split(',').map(v => when(v, ps, zone)).filter(Boolean)); else if (name === 'RDATE') cur.more.push(...value.split(',').map(v => when(v, ps, zone)).filter(Boolean));
  }
  const key = (w, like) => (w.min < 0 ? 'd' + w.n : like.min < 0 ? 'd' + w.n : 't' + moment(w.n, w.min, w.tz)), moved = new Map();
  for (const e of events) if (e.of) { const k = e.uid || ''; if (!moved.has(k)) moved.set(k, new Set()); moved.get(k).add(key(e.of, e.start)).add('d' + e.of.n); }
  for (const e of events) {
    if (e.off || out.length > 6000) continue;
    const s = e.start, whole = s.min < 0, length = whole ? Math.max(1, e.end ? e.end.n - s.n : Math.round((e.long || 1440) / 1440)) : e.end ? Math.max(0, (moment(e.end.n, Math.max(0, e.end.min), e.end.tz) - moment(s.n, s.min, s.tz)) / 6e4) : e.long || 0;
    const lead = (whole ? length : Math.ceil(length / 1440)) + 2, days = e.rule && !e.of ? starts(s, e.rule, B + 1, zone) : [s.n]; for (const x of e.more) if (!days.includes(x.n)) days.push(x.n);
    const skip = new Set(e.ex.map(x => key(x, s))), other = e.of ? null : moved.get(e.uid || '');
    for (const n of days) {
      if (n < A - lead) continue; const k = key({ n, min: s.min, tz: s.tz }, s); if (skip.has(k) || other?.has(k)) continue;
      let date = n, time = '', end = '', count = length;
      if (!whole) { const at = moment(n, s.min, s.tz), [d1, m1] = here(at, device), [d2, m2] = here(at + length * 6e4, device); date = d1; time = `${two(Math.floor(m1 / 60))}:${two(m1 % 60)}`; const midnight = m2 === 0 && d2 > d1; end = length ? (midnight ? '23:59' : `${two(Math.floor(m2 / 60))}:${two(m2 % 60)}`) : ''; count = d2 - d1 + (midnight ? 0 : 1); }
      if (date > B || date + count - 1 < A) continue;
      out.push({ id: 'g' + short((e.uid || '') + k), title: e.title || 'Busy', date: str(date), time, end, days: Math.min(60, Math.max(1, count)), place: e.place || '' });
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || x.time.localeCompare(y.time)).slice(0, 4000);
}
// Google's "secret address in iCal format", and nothing else.
export const goodLink = s => { try { const u = new URL(String(s).trim()); return u.protocol === 'https:' && u.hostname === 'calendar.google.com' && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/calendar\/ical\/[^/]{3,300}\/private-[0-9a-z]{10,100}\/basic\.ics$/i.test(u.pathname) ? u.href : ''; } catch { return ''; } };
