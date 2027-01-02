// How Bao understands typing: word rules and a library of lines. Nothing here learns, guesses or leaves the device.
import { addDays, addMonths, monthEnd, weekday } from './dates.js';

export const clean = t => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2 };
const num = w => Number(w) || NUMS[w] || 0;
const pad = n => String(n).padStart(2, '0');
const real = d => !Number.isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;

// Finds a date in a sentence. loose means "some time that month". Returns what is left of the sentence too.
export function when(text, now) {
  const hit = (re, make) => { const m = text.match(re); if (!m) return null; const r = make(m); return r && { ...r, rest: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() }; };
  const dayNames = DAYS.map(d => `${d}|${d.slice(0, 3)}${d === 'tuesday' ? '|tues' : d === 'thursday' ? '|thur|thurs' : ''}`).join('|'), monthNames = MONTHS.map(m => `${m}|${m.slice(0, 3)}${m === 'september' ? '|sept' : ''}`).join('|');
  const month = w => MONTHS.findIndex(m => m.startsWith(w.slice(0, 3))) + 1, lead = '(?:\\b(?:on|by|for|until|till|in|to|this|before)\\s+)?';
  const exact = (d, m, y) => { let out = `${y || now.slice(0, 4)}-${pad(m)}-${pad(d)}`; if (!real(out)) return null; if (!y && out < now) out = `${Number(now.slice(0, 4)) + 1}-${pad(m)}-${pad(d)}`; return real(out) ? { date: out, loose: false } : null; };
  const named = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${monthNames})\\b`)) || text.match(new RegExp(`\\b(${monthNames}) (\\d{1,2})(?:st|nd|rd|th)?\\b`));
  if (named && !(Number(named[1]) ? exact(Number(named[1]), month(named[2])) || (named[1] === '29' && month(named[2]) === 2) : exact(Number(named[2]), month(named[1])) || (named[2] === '29' && month(named[1]) === 2))) return null; // 31 February: no such day, so don't guess
  return hit(/\b(\d{4})-(\d\d)-(\d\d)\b/, m => (real(m[0]) ? { date: m[0], loose: false } : null))
    || hit(new RegExp(`${lead}\\bday after tomorrow\\b`), () => ({ date: addDays(now, 2), loose: false }))
    || hit(new RegExp(`${lead}\\b(?:tomorrow|tmrw|tmr|tomorow)\\b`), () => ({ date: addDays(now, 1), loose: false }))
    || hit(new RegExp(`${lead}\\b(?:today|tonight|this evening|this afternoon|this morning)\\b`), () => ({ date: now, loose: false }))
    || hit(/\byesterday\b/, () => ({ date: addDays(now, -1), loose: false }))
    || hit(/\b(?:in|by)\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|a couple of)\s+(day|week|month|year)s?\b/, m => { const n = num(m[1].replace('a couple of', 'couple')); if (!n || n > 500) return null; return m[2] === 'day' ? { date: addDays(now, n), loose: false } : m[2] === 'week' ? { date: addDays(now, n * 7), loose: false } : { date: monthEnd(addMonths(now, n * (m[2] === 'year' ? 12 : 1))), loose: true }; })
    || hit(new RegExp(`${lead}\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${monthNames})\\b(?:,? (\\d{4}))?`), m => exact(Number(m[1]), month(m[2]), m[3]))
    || hit(new RegExp(`${lead}\\b(${monthNames}) (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`), m => exact(Number(m[2]), month(m[1]), m[3]))
    || hit(new RegExp(`${lead}\\b(next )?(${dayNames})\\b`), m => { const to = DAYS.findIndex(d => d.startsWith(m[2].slice(0, 3))), n = (to - weekday(now) + 7) % 7 || 7; return { date: addDays(now, n), loose: false }; })
    || hit(new RegExp(`${lead}\\b(?:the |next )?weekend\\b`), () => ({ date: addDays(now, (6 - weekday(now) + 7) % 7), loose: false }))
    || hit(new RegExp(`${lead}\\bnext week\\b`), () => ({ date: addDays(now, (1 - weekday(now) + 7) % 7 || 7), loose: false, week: true }))
    || hit(new RegExp(`${lead}\\bthis week\\b`), () => ({ date: addDays(now, (7 - weekday(now)) % 7), loose: false }))
    || hit(new RegExp(`${lead}\\bnext month\\b`), () => ({ date: monthEnd(addMonths(now, 1)), loose: true }))
    || hit(new RegExp(`${lead}\\bthis month\\b`), () => ({ date: monthEnd(now), loose: true }))
    || hit(new RegExp(`${lead}\\b(${MONTHS.join('|').replace('|may|', '|')}|(?<=(?:in|by|to|until|till|for) )may)\\b(?: (\\d{4}))?`), m => { const n = month(m[1]), y = Number(m[2]) || Number(now.slice(0, 4)) + (pad(n) < now.slice(5, 7) ? 1 : 0); return { date: monthEnd(`${y}-${pad(n)}-01`), loose: true }; })
    || hit(/\b(?:on |by )?the (\d{1,2})(?:st|nd|rd|th)\b/, m => { const d = `${now.slice(0, 8)}${pad(m[1])}`; if (real(d) && d >= now) return { date: d, loose: false }; const n = `${addMonths(now, 1).slice(0, 8)}${pad(m[1])}`; return real(n) ? { date: n, loose: false } : null; });
}
export function clock(text) {
  const m = text.match(/\b(?:at |by )?(\d{1,2})(?:[:.h](\d\d))?\s?(am|pm)\b/) || text.match(/\b(?:at |by )?(\d{1,2})[:h](\d\d)\b()/) || text.match(/\bat (\d{1,2})\b()()/);
  const word = !m && text.match(/\b(?:at )?(noon|midday|midnight)\b/);
  if (word) return { time: word[1] === 'midnight' ? '00:00' : '12:00', rest: text.replace(word[0], ' ').replace(/\s+/g, ' ').trim() };
  if (!m) return null;
  let hour = Number(m[1]);
  const min = Number(m[2] || 0);
  if (m[3] === 'pm' && hour < 12) hour += 12; else if (m[3] === 'am' && hour === 12) hour = 0; else if (!m[3] && !m[2] && hour >= 1 && hour <= 6) hour += 12; // "at 5" means the afternoon
  if (hour > 23 || min > 59) return null;
  return { time: `${pad(hour)}:${pad(min)}`, rest: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim() };
}

// ---------- matching a few typed words to something you wrote earlier ----------
const SMALL = new Set('a an the to of for my me i in on at and or is it do up with this that from have has had just been get got'.split(' '));
const stem = w => w.replace(/'s$/, '').replace(/(ing|ied|ed|es|s)$/, m => (w.length - m.length >= 3 ? '' : m));
const ALIAS = [[/\bhk\b/g, 'hong kong'], [/\b(resume|résumé|curriculum vitae)\b/g, 'cv'], [/\bdoc('s)? appointment\b/g, 'doctor appointment'], [/\buni\b/g, 'university']];
export const words = t => ALIAS.reduce((s, [re, to]) => s.replace(re, to), clean(t)).replace(/[^a-z0-9' /]/g, ' ').split(/[\s/]+/).filter(w => w && !SMALL.has(w)).map(stem);
function near(a, b) {
  if (a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)))) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, off = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++off > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; }
  return off + (a.length - i) + (b.length - j) <= 1;
}
// items: [{ title, also }]. Returns the best ones, best first, when enough of the typed words fit.
export function find(text, items, least = 0.5) {
  const typed = words(text);
  if (!typed.length) return [];
  return items.map(x => { const own = words(x.title), extra = words(x.also || ''), hits = typed.filter(w => own.some(o => near(w, o))).length, soft = typed.filter(w => !own.some(o => near(w, o)) && extra.some(o => near(w, o))).length; return { x, score: (hits + soft * 0.6) / typed.length, hits, cover: hits / (own.length || 1) }; })
    .filter(r => r.hits > 0 && r.score >= least).sort((a, b) => b.score - a.score || b.cover - a.cover).map(r => ({ ...r.x, score: r.score }));
}

// ---------- levels, yes and no ----------
const LEVEL = [[/\bnot (?:so |too |that |very |really )?(good|great)\b|\bmeh\b|\blow\b|\bpoor\b|\bdown\b|\bso-so\b/, 2], [/\bnot (?:too |so |that )?bad\b|\bok(ay)?\b|\bfine\b|\balright\b|\baverage\b|\bdecent\b/, 3], [/\bawful\b|\bterrible\b|\bhorrible\b|\brough\b|\bbad\b|\bworst\b|\bshit\b|\bcrap\b/, 1], [/\bgreat\b|\bamazing\b|\bbest\b|\bexcellent\b|\bfantastic\b|\bperfect\b|\bbrilliant\b|\bawesome\b/, 5], [/\bgood\b|\bnice\b|\blovely\b|\bwell\b|\bsolid\b/, 4]];
export function level(text, own = []) {
  const t = clean(text), i = own.findIndex(w => w && t.includes(w.toLowerCase())), n = t.match(/^(?:a |an )?([1-5])(?:\s?(?:\/|out of) ?5)?$/) || t.match(/\b([1-5])\s?(?:\/|out of) ?5\b/);
  if (i >= 0) return i + 1;
  return n ? Number(n[1]) : LEVEL.find(([re]) => re.test(t))?.[1] || 0;
}
export const yes = t => /^(y|yes|yeah|yep|yup|ya|sure|ok|okay|please|do it|go on|go ahead|sounds good|definitely|of course|absolutely)\b/.test(clean(t));
export const no = t => /^(n|no|nope|nah|not now|not really|no thanks|don't|leave it|never)\b/.test(clean(t));
export const skip = t => /^(skip|next|pass|later|dunno|don't know|i don't know|idk|not sure|nothing|none|no idea)\b/.test(clean(t));
export const stop = t => /^(stop|cancel|quit|exit|enough|end|forget it|never ?mind|i'm done|that's all|that's it)\b/.test(clean(t));

// ---------- reading a sentence ----------
const list = t => t.split(/,|;|\band\b|&|\+/).map(x => x.replace(/^(some|a|an|the|more)\s+/, '').trim()).filter(Boolean);
const SPORTS = [[/\b(ran|run|running|jog|jogged|jogging)\b/, 'Run'], [/\b(gym|weights|lifted|lifting|workout|worked out|trained)\b/, 'Gym'], [/\b(walk|walked|walking)\b/, 'Walk'], [/\b(swam|swim|swimming)\b/, 'Swim'], [/\byoga\b/, 'Yoga'], [/\b(hike|hiked|hiking)\b/, 'Hike'], [/\b(cycle|cycled|cycling|biked|bike ride)\b/, 'Cycling'], [/\b(climb|climbed|climbing)\b/, 'Climbing']];
// ---------- the details of an event ----------
const WEEKDAY = DAYS.map(d => `${d}|${d.slice(0, 3)}${d === 'tuesday' ? '|tues' : d === 'thursday' ? '|thur|thurs' : ''}`).join('|'), MONTH = MONTHS.map(m => `${m}|${m.slice(0, 3)}`).join('|'), COUNT = '\\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten', UNIT = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' };
const gone = (text, m) => `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(), dayNo = w => DAYS.findIndex(d => d.startsWith(w.slice(0, 3)));
const hhmm = (h, m, ap) => { let n = Number(h); if (ap === 'pm' && n < 12) n += 12; if (ap === 'am' && n === 12) n = 0; return n * 60 + Number(m || 0); }, asTime = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
// Finds how often, how long and until when. Gives only what was said: { repeat, every, on, end, mins, days, time, date, allday } and the rest of the words.
export function details(text, now) {
  const out = {}; let m;
  const take = re => { m = text.match(re); if (m) text = gone(text, m); return m; };
  // "from monday to friday", "3-7 january"
  if ((m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s?(?:-|–|to|till|until)\\s?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH})\\b`)))) { const a = when(`${m[1]} ${m[3]}`, now), b = when(`${m[2]} ${m[3]}`, now), n = a && b ? (Date.parse(b.date) - Date.parse(a.date)) / 864e5 : -1; if (n > 0 && n < 60) { text = gone(text, m); Object.assign(out, { date: a.date, days: n + 1 }); } }
  else if ((m = text.match(new RegExp(`\\bfrom ((?:${WEEKDAY})|today|tomorrow|\\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:${MONTH})) (?:to|till|until|through) ((?:${WEEKDAY})|\\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:${MONTH}))\\b`)))) { const a = when(m[1], now), b = a && when(m[2], now); let n = b ? (Date.parse(b.date) - Date.parse(a.date)) / 864e5 : 0; if (n < 0 && /^[a-z]+$/.test(m[2])) n += 7; if (n > 0 && n < 60) { text = gone(text, m); Object.assign(out, { date: a.date, days: n + 1 }); } }
  if (take(/\b(?:every|each) (?:working day|weekday|week day)s?\b|\bon weekdays\b/)) out.repeat = 'weekdays';
  else if (take(new RegExp(`\\b(?:(?:every|each) (?=(?:${WEEKDAY}))|on (?=(?:${DAYS.join('|')})s))((?:${WEEKDAY})s?(?:(?:,| and|, and| &) (?:${WEEKDAY})s?)*)\\b`))) {
    const on = [...new Set(m[1].split(/,|\band\b|&/).map(x => dayNo(x.trim())).filter(n => n >= 0))].sort();
    let date = now; while (!on.includes(weekday(date))) date = addDays(date, 1); Object.assign(out, { repeat: 'weekly', date, ...(on.length > 1 && { on }) }); }
  else if (take(/\bevery (other|second|two|three|four|six|\d{1,2}) (day|week|month|year)s?\b/)) Object.assign(out, { repeat: UNIT[m[2]], every: num(m[1]) || 2 });
  else if (take(/\b(?:every ?day|each day|daily)\b/)) out.repeat = 'daily'; else if (take(/\b(?:(?:every|each|once a) week|weekly)\b/)) out.repeat = 'weekly'; else if (take(/\b(?:(?:every|each|once a) month|monthly)\b/)) out.repeat = 'monthly'; else if (take(/\b(?:(?:every|each|once a) year|yearly|annually)\b/)) out.repeat = 'yearly';
  if (take(/\ball[- ]day(?: long)?\b/)) out.allday = true;
  // "3-5pm", "from 14:00 to 15:30"
  const span = text.match(new RegExp(`\\b(from |between |at )?(\\d{1,2})(?:[:.](\\d\\d))?\\s?(am|pm)?\\s?(?:-|–|to|till|until|and)\\s?(\\d{1,2})(?:[:.](\\d\\d))?\\s?(am|pm)?\\b(?! (?:${MONTH})\\b)`));
  if (span && (span[1] || span[3] || span[4] || span[6] || span[7])) { let a = hhmm(span[2], span[3], span[4]), b = hhmm(span[5], span[6], span[7]); if (!span[4] && span[7] === 'pm' && a < 720 && a + 720 < b) a += 720; if (!span[4] && !span[7] && a < 420) a += 720; if (b <= a && !span[7]) b += 720; if (a < 1440 && b < 1440 && b > a) { text = gone(text, span); Object.assign(out, { time: asTime(a), end: asTime(b) }); } }
  if (!out.end && take(/\b(?:until|till) (\d{1,2})(?:[:.](\d\d))?\s?(am|pm)?\b/)) { const n = hhmm(m[1], m[2], m[3]); out.end = asTime((!m[3] && !m[2] && n < 420 ? n + 720 : n) % 1440); }
  if (take(/\b(?:for )?(?:an hour and a half|1\.5 (?:hours|h)\b|one and a half hours)/)) out.mins = 90; else if (take(/\b(?:for )?half an hour\b/)) out.mins = 30;
  else if (take(new RegExp(`\\bfor (${COUNT}) (hour|hr|minute|min|day|week)s?\\b`)) || take(/\b(?:for )?(\d{1,3})\s?(h|hr|hour|m|min|minute)s?\b/)) { const n = num(m[1]), u = m[2]; if (u === 'day' || u === 'week') out.days = Math.min(60, n * (u === 'week' ? 7 : 1)); else out.mins = Math.min(1439, n * (u[0] === 'h' ? 60 : 1)); }
  return { ...out, rest: text };
}
// The part of the day, when someone answers in words.
export const partOfDay = t => [[/\bbreakfast\b/, '08:00'], [/\bmorning\b/, '09:00'], [/\b(lunch|noon|midday)\b/, '12:00'], [/\bafternoon\b/, '15:00'], [/\b(dinner|supper|evening)\b/, '19:00'], [/\b(tonight|night)\b/, '20:00']].find(([re]) => re.test(t))?.[1] || '';
export const addMinutes = (time, n) => { const t = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + n; return t >= 1440 ? '23:59' : asTime(t); };
const spell = t => t.charAt(0).toUpperCase() + t.slice(1);
// "dentist on friday at 3pm" to a title, a date and a time.
function plain(rest, now) {
  const x = details(rest, now); rest = x.rest;
  const d = when(rest, now); if (d) rest = d.rest;
  const c = !x.time && clock(rest); if (c) rest = c.rest;
  const time = x.time || c?.time || '', end = x.end && (!time || x.end > time) ? x.end : time && x.mins ? addMinutes(time, x.mins) : '', more = Object.fromEntries(Object.entries({ end, mins: !time && x.mins, repeat: x.repeat, every: x.every, on: x.on, days: x.days, allday: x.allday }).filter(([, v]) => v));
  rest = rest.replace(/^(a |an |to )+/, '').replace(/\s+(on|at|by|for|to|in)$/, '').replace(/\s+(?:to|in|on) (?:my |the )?(?:calendar|plans?|diary)$/, '').trim();
  return { title: rest.length > 1 ? rest : '', date: x.date || (d ? d.date : now), time, dated: !!(d || x.date), ...more };
}
// What a sentence asks for: { do, ... }. things: { steps, plans, goals }, each [{ id, title, also }]. raw keeps your capitals for titles.
export function read(raw, { now, things = {}, levels = [] }) {
  const t = clean(raw).replace(/^(hey |hi |ok |okay |please |can you |could you |would you |bao,? |so |um+ |and )+/, '').replace(/[!.]+$/, ''), open = [...(things.steps || []), ...(things.plans || [])];
  const keep = part => { const i = raw.toLowerCase().replace(/[’‘]/g, "'").indexOf(part); return spell(i < 0 ? part : raw.slice(i, i + part.length)); }; // "buy IKEA lamp" stays IKEA
  const ask = /\?$/.test(t) || /^(what|when|how|where|who|why|which|do|does|did|is|are|am|will|should|can|tell|show)\b/.test(t);
  let m;
  if (/\b(suicid|kill myself|end my life|want to die|don't want to (live|be here|exist)|hurt myself|harm myself|self.?harm|better off dead)/.test(t)) return { do: 'crisis' };
  if (/^undo\b|^(put|change|take) (it|that) back/.test(t)) return { do: 'undo' };
  if (/\b(check.?in|weekly review|review (my|the) week|look back)\b/.test(t)) return { do: 'checkin' };
  if (!/\b(how (much|long|many)|target|aim)\b/.test(t) && (/^(start|begin|let's|time to|i want to|i'm going to|help me)?\s*(a )?(study|studying|focus|revise|revision)( session| timer| time)?\b/.test(t) || /\bstart .*\b(study|focus|session|timer)\b/.test(t))) return { do: 'study', goal: find(t.replace(/\b(start|study\w*|focus|session|timer|for)\b/g, ''), things.goals || [])[0], minutes: Number(t.match(/\b(\d{2,3})\s?(m|min|mins|minutes)\b/)?.[1]) || 0 };
  if ((m = t.match(/^(?:note|write down|make a note|jot down|remember(?! to\b))(?: that)?:?\s+(.{2,})/))) return { do: 'note', text: keep(m[1]) };
  if ((m = t.match(/^(?:move|push|shift|postpone|delay|reschedule|change|set)\s+(.+)/))) {
    const d = when(m[1], now), to = d && find(d.rest.replace(/\b(to|by|until|till|back)\b/g, ''), open);
    if (d) return { do: 'move', date: d.date, loose: d.loose, item: to[0], others: to.slice(1, 4), text: d.rest };
    if (!/\b(theme|mode|name|colou?r)\b/.test(t)) return { do: 'move', item: find(m[1], open)[0], text: m[1] };
  }
  const lv = level(t, levels);
  if (!ask && lv && (/^rate\b/.test(t) || (/\b(today|yesterday|day)\b/.test(t) && /\b(was|been|is|had|feels?)\b/.test(t)))) return { do: 'rate', level: lv, date: when(t, now)?.date || now };
  if ((m = t.match(/^(?:add|put|get|buy|we need|i need)\s+(.+?)\s+(?:to|on|onto|for)?\s*(?:my |the )?(?:shopping|grocer(?:y|ies)|buy|to.?buy)(?: list)?$/)) || (m = t.match(/^(?:buy|we need|i need to buy|i need to get|i'm out of|we're out of|(?:i've |we've )?run out of|ran out of)\s+(.+)/)) || (m = t.match(/^add\s+(.+?)\s+to (?:my |the )?list$/))) if (!when(m[1], now)) return { do: 'shop', items: list(m[1]).map(keep) };
  const sport = !ask && SPORTS.find(([re]) => re.test(t)), spent = t.match(/\b(\d+(?:\.\d+)?)\s?(m|min|mins|minutes|h|hr|hrs|hour|hours)\b/) || t.match(/\b(an?|half an) (hour)\b/);
  if (sport && spent && !/^(remind|plan|schedule|i need to|i have to)/.test(t) && (when(t, now)?.date || now) <= now) return { do: 'train', date: when(t, now)?.date || now, kind: sport[1], minutes: Math.round(spent[1] === 'half an' ? 30 : (num(spent[1]) || 1) * (/^h/.test(spent[2]) ? 60 : 1)), effort: /\b(hard|tough|brutal)\b/.test(t) ? 3 : /\b(easy|light|gentle)\b/.test(t) ? 1 : 2 };
  if (!ask && ((m = t.match(/^(?:i(?:'ve| have)? ?)?(?:just |already |finally )?(?:finished|done|did|completed|complete|tick off|tick|mark off|mark|check off|finish)(?: with)?\s+(.+?)(?: as done| off)?$/)) || (m = t.match(/^(.+?) (?:is|are|has been) (?:done|finished|complete|completed)$/)))) { const got = find(m[1], open); return { do: 'done', item: got[0], others: got.slice(1, 4), text: m[1] }; }
  if (!ask && /^i(?:'ve| have)? ?(just |already |finally )?\w+(ed|nt|ght|d)\b/.test(t)) { const got = find(t.replace(/^i(?:'ve| have)? ?/, ''), open, 0.66); if (got[0]) return { do: 'done', item: got[0], others: got.slice(1, 4), text: t, unsure: true }; }
  if ((m = t.match(/^(?:remind me(?: to| about)?|remember to|don't let me forget(?: to)?|plan|schedule|add|book|put|i need to|i have to|i must|i should|i've got to|i gotta)\s+(.+)/))) {
    const p = plain(m[1], now);
    if (p.title) return { do: 'plan', ...p, title: keep(p.title) };
  }
  if (/\b(dark|light) (mode|theme)\b/.test(t)) return { do: 'mode', mode: /\bdark\b/.test(t) ? 'dark' : 'light' };
  if ((m = t.match(/^(?:go to|open|show me|take me to)\s+(?:the |my )?(calendar|goals|food|insights|meals|training|study|settings|wardrobe)\b/))) return { do: 'go', to: m[1] };
  for (const [id, re] of QUESTIONS) if (re.test(t)) return { do: 'ask', id, date: when(t, now)?.date, goal: find(t.replace(/\b(when|how|long|until|till|days|is|are|my|goal|exam|going|progress)\b/g, ''), things.goals || [])[0] };
  const bare = !ask && !/^(i|i'm|im|i've|i'll|it|it's|that|this|today|yesterday|my|we|you|he|she|they)\b/.test(t) && plain(t, now), made = bare && bare.title && (bare.dated || bare.time) && { do: 'plan', ...bare, title: keep(bare.title) };
  if (made && made.time) return made;
  for (const [id, re] of CHAT) if (re.test(t)) return { do: 'chat', id };
  if (made) return made;
  return { do: 'lost', text: raw.trim(), ask, near: find(t, open, 0.34).slice(0, 2) };
}
const QUESTIONS = [
  ['game', /\b(play|game)\b.*\b(game|play|something|rock|with)\b|\brock,? paper|^(play|games?)$/],
  ['talk', /^(let'?s |can we |want to )?(talk|chat|gossip)( with me| to me| about (something|anything))?$|\btalk to me\b|\bi'?m (so )?bored\b|^bored$|\btell me something\b|\bask me (something|anything|a question)\b|\blet'?s (talk|chat)\b/],
  ['cook', /\bwhat (can|should|could) (i|we) (cook|make|eat)\b|\bwhat'?s for (dinner|lunch|supper)\b/],
  ['help', /^(help|\?+|commands)$|\bwhat can (you|i)\b|\bhow do(es)? (you|this|i use) /],
  ['study', /\bhow (much|long|many).*\b(stud|hours|focus|revis)|\bstud(y|ied|ying)\b.*\b(so far|this week|total|hours|progress)/],
  ['train', /\b(train|workout|exercise|gym|points)\w*\b.*\b(week|so far|today|much|many|doing)|\bhow (much|many).*\b(train|exercis|workout)/],
  ['food', /\b(kcal|calories|protein|macros)\b|\bwhat (have|did) i eat|\bhow much (have|did) i eat/],
  ['until', /\b(when|how long|how many (days|weeks|months)|days? (until|till|to))\b/],
  ['week', /\bhow('?s| is| am| was| did| has)\b.*\b(i|week|going|doing|do|progress|been)\b|\b(my|this) week\b|\bsummary\b|\bfeedback\b|\bprogress\b/],
  ['next', /\bwhat('?s| is| should| do)\b.*\b(next|do now|i do|focus on|start|work on)\b|\bwhere (do|should) i (start|begin)|^next$|\bbored\b|\bsuggest/],
  ['day', /\bwhat('?s| is| do| have)\b.*\b(today|tomorrow|on|plan|plans|planned|happening|up)\b|\b(today|tomorrow)'?s? plans?\b|\bam i (busy|free)\b|\bagenda\b|^(today|tomorrow)$/],
  ['late', /\b(late|overdue|behind|missed|slipp)/],
  ['goals', /\b(goals?|milestones?)\b/],
];
// Small talk and feelings, most serious first.
const CHAT = [
  ['ill', /\b(sick|ill|flu|fever|unwell|headache|migraine|covid|in pain)\b/],
  ['panic', /\b(panic|anxious|anxiety|overwhelm|stress|worried|worry|scared|nervous|pressure|too much)/],
  ['sad', /\b(sad|depress|cry|crying|lonely|alone|hopeless|heartbroken|miserable|hate my ?(self|life)|feel(ing)? (down|low|bad|awful|terrible|like shit))/],
  ['angry', /\b(angry|furious|pissed|annoyed|frustrat|irritat|mad at)/],
  ['tired', /\b(tired|exhaust|sleepy|burn(t|ed)? ?out|knackered|drained|no energy|can't sleep|insomnia)/],
  ['stuck', /\b(unmotivated|motivation|motivate|lazy|procrastinat|can't (start|focus|be bothered)|stuck|give up|giving up|pointless|failing|failed|failure)/],
  ['ai', /\b(ai|a\.i\.|robot|chat ?gpt|bot|real|human|alive|sentient)\b/],
  ['who', /\b(who|what) are you\b|\byour name\b|\babout you(rself)?\b|\bhow old\b/],
  ['joke', /\b(joke|funny|make me laugh|entertain)\b/],
  ['love', /\b(love|like|adore) (you|bao|u)\b|\bcute\b|\bgood (bao|boy|bun|dumpling)\b|\bbest friend\b/],
  ['rude', /\b(stupid|dumb|idiot|useless|shut up|hate you|fuck|bitch|annoying)\b/],
  ['thanks', /\b(thanks|thank you|thx|ta|cheers|appreciate)\b/],
  ['eat', /\b(eat you|hungry|dumplings?|steamed|dinner|lunch|breakfast)\b/],
  ['happy', /\b(happy|excited|yay|woo|amazing|proud|i did it|passed|got the job|good news|celebrat|great|good|nice)\b/],
  ['how', /\bhow are you\b|\bhow('?s| is) (it going|life)\b|\bwhat'?s up\b|\bsup\b|\byou ok/],
  ['weather', /\b(weather|rain|news|score|traffic|bitcoin|stock)\b/],
  ['time', /\bwhat (time|day|date)\b|\bthe time\b/],
  ['hk', /\bhong ?kong\b/],
  ['bye', /\b(bye|good ?night|see you|later|gotta go|cya)\b/],
  ['hello', /^(hi+|hey+|hello+|yo|hiya|howzit|good (morning|afternoon|evening)|morning|evening|sup)?$|\b(hello|howzit)\b/],
];
export const LINES = {
  ill: ['Then today’s job is soup and rest. Everything else can wait, and I can move things for you.', 'Get under a blanket. I’ll be warm nearby, professionally. Want your plans moved?'],
  panic: ['That’s a lot at once. Let’s make it smaller: one thing, ten minutes, then stop. Want me to pick it?', 'Breathe out slowly, longer than you breathed in. Now, what’s the one thing that can’t wait? The rest can move.'],
  sad: ['I’m sorry it feels like that. You don’t have to fix today. Is there someone you could message, even just to say hi?', 'That sounds heavy. I’m only a dumpling, but I’m staying right here. Something small and kind first: water, air, or a person you like.'],
  angry: ['Fair. Want to write it down? I can put it in today’s note, where nobody else sees it.', 'I would be steaming too. I usually am. A walk helps some people.'],
  tired: ['Then go smaller today. Ten minutes counts, and so does sleep.', 'Rest is part of the recipe. Dough that never rests goes tough. Want me to move something?'],
  stuck: ['Try this: do it badly for ten minutes. You’re allowed to stop after that.', 'Motivation usually shows up after you start, late and out of breath. Shall we do one tiny step?'],
  ai: ['Nope, no AI in here. I’m flour, water and a long list of “if they say this, say that”. Everything stays in your app.', 'I’m a dumpling with a script. I match your words to things I know, so I’ll sometimes get it wrong.'],
  who: ['I’m your dumpling. I keep an eye on your goals, tidy your plans and wear silly hats.', 'Round, warm and mostly filling. I can also change things in this app if you ask.'],
  joke: ['Why did the dumpling get promoted? It always rose to the occasion. That’s bread, actually. I’ve been thinking about it for weeks.', 'I told the noodles a secret. They couldn’t keep it straight.', 'What do you call a dumpling with a plan? Me. That’s the joke. I’m very organised.', 'I was going to tell you a soup joke, but it’s a bit thin.'],
  love: ['I’m going to go pink. Pinker.', 'I love you too. Please don’t tell the rice.'],
  rude: ['Ouch. Right in the filling. What did I get wrong? Type help to see what I do understand.', 'Noted. I’m quite squashy, I’ll recover.'],
  thanks: ['Any time. Truly, I live here.', 'You’re welcome! I did a small spin.'],
  eat: ['I hear you, and I’m choosing to believe you mean other dumplings.', 'Food page is the bowl icon. I am not on the menu.'],
  happy: ['Yes! I’m doing the dance. You can’t see it, but it’s mostly wobbling.', 'Wonderful. Want me to put that in today’s note so you can find it again?'],
  how: ['Warm, round, slightly damp. So, perfect. How about you?', 'I’m good! I spent the morning standing very still.'],
  weather: ['I only know what’s inside this app. In here it’s always steamy.', 'No idea, I don’t go outside. I can tell you what’s on your calendar though.'],
  hk: ['Home of my people! I already know which window seat I want on the tram.', 'I’ve got cousins there. Hundreds. Most of them are in baskets.'],
  bye: ['Bye! I’ll stand here until you’re back.', 'Sleep well. I’ll guard the calendar.'],
  hello: ['Hello! What are we doing?', 'Hi! I was just thinking about you. And soup.'],
  lost: ['I don’t know that one. I’m a small dumpling with a fixed list of words.', 'That went over my pleats. Want me to keep it somewhere?', 'I don’t have an answer for that, and I’d rather say so than make one up.'],
  lostq: ['Good question, and I don’t have the answer in here.', 'I can only answer questions about what’s in this app. Try “how’s my week” or “what’s next”.'],
};
// What got in the way, in your own words, sorted into something useful.
export const BLOCKS = [
  ['ill', /\b(sick|ill|flu|unwell|headache|migraine|doctor)\b/, 'Being unwell doesn’t count against you.'],
  ['tired', /\b(tired|exhaust|sleep|energy|burn)/, 'Tired weeks need smaller steps, not more willpower.'],
  ['busy', /\b(work|busy|time|meeting|deadline|hours|overtime|job)\b/, 'Full weeks happen. One thing with a day and a time beats five without.'],
  ['distract', /\b(phone|distract|scroll|social|tiktok|youtube|netflix|gam(e|ing)|focus)/, 'The study clock is good for this. I keep watch.'],
  ['low', /\b(motivat|lazy|procrastinat|bother|stuck|bored|mood|sad|stress|anxi|overwhelm)/, 'Then next week gets one tiny step, just to get rolling.'],
  ['people', /\b(family|friend|partner|visit|kids|party|wedding|travel|trip|holiday)/, 'People are a good reason. Goals can share a week with them.'],
  ['none', /^(nothing|none|no|nope|nah|not much|all good)\b/, 'Nothing in the way! Smooth as dough.'],
];
export const block = t => BLOCKS.find(([, re]) => re.test(clean(t)));
