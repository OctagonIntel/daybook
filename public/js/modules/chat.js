// Talking to Bao, and the weekly check-in. Words are matched in talk.js; this file looks things up and makes the changes.
import { register, all, get, getAny, set, put, newId, settle, h, ui, settings, today, addDays, addMonths, monthStart, monthEnd, weekStart, range, fmt, act, can, counting, requestRender } from '../core.js';
import { bao, baoName, earned, rewardSince } from './bao.js';
import { plansOn, eventsOn, isDone, openPlan, planBy } from './plans.js';
import { canTick, tidyWhen, first, inWords } from '../plan-dates.js';
import { journeys, stepsOf, status, away } from './journeys.js';
import { ratingOf, levelName, LEVELS } from './rating.js';
import { pointsOn } from './training.js';
import { studiedFor, aim } from './study.js';
import { length } from './study-clock.js';
import { topics, GAMES, MORE, JOKES } from '../smalltalk.js';
import { facts, known, hold, erase, say, taste, enjoy } from './memory.js';
import { learn, recall, swap } from './memory-read.js';
import { details, partOfDay, addMinutes, clock, read, level, yes, no, skip, stop, clean, when, block, LINES } from '../talk.js';

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const dayName = d => (d === today() ? 'today' : d === addDays(today(), 1) ? 'tomorrow' : d === addDays(today(), -1) ? 'yesterday' : fmt(d, { weekday: 'long', ...(Math.abs(Date.parse(d) - Date.parse(today())) > 6 * 864e5 ? { day: 'numeric', month: 'long' } : {}) }));
const dated = (d, loose) => (loose ? fmt(d, { month: 'long', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }) : dayName(d));
const list = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const cut = (t, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

// ---------- the conversation ----------
const chat = () => (ui.chat ||= { log: [], seen: 0, used: {}, flow: null, undo: null });
// Lines come round in turn, so he doesn't repeat himself straight away.
const line = id => { const c = chat(), l = LINES[id], i = c.used[id] ?? Math.floor(Math.random() * l.length); c.used[id] = i + 1; return l[i % l.length]; };
function bring() { requestRender(); setTimeout(() => { const box = document.querySelector('.chatlog'); if (box) box.scrollTop = box.scrollHeight; }, 20); }
function bot(text, chips = [], mood = 'happy') { chat().log.push({ who: 'bao', text, chips: chips.filter(Boolean), mood }); if (chat().log.length > 80) { chat().log.splice(0, 20); chat().seen = Math.max(0, chat().seen - 20); } bring(); }
const me = text => { chat().log.push({ who: 'me', text }); };
const chip = (label, run) => ({ label, run });
const sayChip = label => chip(label, () => answer(label));
const go = (label, view) => chip(label, () => { ui.view = view; requestRender(); scrollTo(0, 0); });

// Makes a change and remembers how to take it back.
function change(ops) {
  chat().undo = ops.map(({ id, patch }) => { const old = getAny(id); return { id, patch: old && !old.deleted ? Object.fromEntries(Object.keys(patch).map(k => [k, old[k] ?? (typeof patch[k] === 'boolean' ? false : '')])) : { deleted: true } }; });
  put(...ops.map(o => ({ id: o.id, patch: { deleted: false, ...o.patch } })));
}
const undo = () => { const u = chat().undo; if (!u) return bot('There’s nothing for me to undo. I’ve been very well behaved.'); chat().undo = null; if (typeof u === 'function') { u(); return bot('Gone again. I never heard it.'); } put(...u); bot('Put back the way it was.'); };
const UNDO = () => chip('Undo', undo);

// ---------- changes ----------
const items = () => ({
  steps: can('goals.steps') ? journeys().filter(g => !g.done).flatMap(g => stepsOf(g).filter(s => !s.done).map(s => ({ id: s.id, title: s.title, also: g.title, kind: 'step' }))) : [],
  plans: can('plans.add') ? range(addDays(today(), -7), addDays(today(), 30)).flatMap(d => plansOn(d).filter(p => !p.repeat && !isDone(p, d)).map(p => ({ id: p.id, title: p.title, date: d, kind: 'plan', shared: !!p.shared }))).concat(plansOn(today()).filter(p => p.repeat && !isDone(p, today())).map(p => ({ id: p.id, title: p.title, date: today(), kind: 'plan', repeats: true, shared: !!p.shared }))) : [],
  goals: journeys().filter(g => !g.done).map(g => ({ id: g.id, title: g.title })),
});
function finish(x) {
  const had = earned();
  if (x.kind === 'plan') change([{ id: `done:${x.id}:${x.date}`, patch: { type: 'done', on: true } }]); else change([{ id: x.id, patch: { done: today() } }]);
  rewardSince(had, 'On time!', null);
  const s = get(x.id), g = x.kind === 'step' && get(s.goal), next = g && status(g).next;
  return `Ticked “${x.title}”. ${x.kind === 'step' && s.date && s.date >= today() ? 'On time, too. ' : ''}${g ? (next ? `Next on that road: ${next.title}.` : `That was the last step of ${g.title}!`) : ''}`.trim();
}
function move(x, date, loose) {
  if (x.shared) return `“${x.title}” is on someone else’s calendar too, so I’ll leave moving it to you. Tap it in the calendar.`;
  if (x.kind === 'plan' && x.repeats) return `“${x.title}” repeats, so I’d rather you moved it in the calendar. I don’t want to shift all of them by accident.`;
  change([{ id: x.id, patch: x.kind === 'plan' ? { date } : { date, loose: !!loose } }]);
  const g = x.kind === 'step' && get(get(x.id).goal);
  return `“${x.title}” is now ${loose ? 'for' : 'on'} ${dated(date, loose)}.${g?.due && date > g.due ? ` That’s after ${g.title} is meant to finish, so the goal date may need a nudge too.` : ''}`;
}
function plan(title, date, time = '') {
  if (!can('plans.add')) return 'Plans are switched off in Settings, so I’ve nowhere to put that.';
  change([{ id: newId('plan'), patch: { type: 'plan', title: title.slice(0, 200), date, time, repeat: '', goal: '' } }]);
  return `“${title}” is on ${dayName(date)}${time ? ` at ${time}` : ''}.`;
}
// ---------- asking before something goes in the calendar ----------
// Bao asks for what's missing, one thing at a time. Everything you say is listened to at every question, so "Friday at 3 for an hour" answers three.
const ROUGHLY = /\b(birthday|bday|anniversary)\b/i, TASK = /\bremind me\b|\b(need|have|got) to\b|\bto.?do\b|\bmust\b/i;
const same = title => { const key = clean(title); return all('plan').filter(p => p.time && clean(p.title) === key).sort((a, b) => b.date.localeCompare(a.date))[0]; };
function making(r, raw) {
  if (!can('plans.add')) return bot('Plans are switched off in Settings, so I’ve nowhere to put that.');
  const v = { title: r.title, date: r.dated ? r.date : '', time: r.time || '', end: r.end || '', mins: r.mins || 0, repeat: r.repeat || '', every: r.every || 1, on: r.on || [], days: r.days || 1, known: { time: !!r.time || !!r.allday || r.days > 1, long: !!r.end || r.days > 1 || !!r.allday, often: !!r.repeat } };
  if (ROUGHLY.test(v.title) && !v.repeat) Object.assign(v, { repeat: 'yearly', known: { time: true, long: true, often: true } });
  if (TASK.test(raw)) v.known.long = v.known.often = true;
  chat().making = { v, misses: 0 }; wonder();
}
const STEPS = [
  ['title', v => v.title, () => ({ q: 'What shall I call it?', picks: [] })],
  ['date', v => v.date, v => ({ q: `“${v.title}”, lovely. Which day?`, picks: ['Today', 'Tomorrow', ...[2, 3, 4].map(n => fmt(addDays(today(), n), { weekday: 'long' })), 'Next week'] })],
  ['time', v => v.known.time || v.time, v => { const old = same(v.title); return { q: `What time on ${dayName(v.date)}?${old ? ` Last time it was ${old.time}.` : ''}`, picks: [...new Set([old?.time, '09:00', '12:00', '15:00', '19:00'].filter(Boolean)), 'All day'] }; }],
  ['long', v => v.known.long || !v.time || v.end, () => ({ q: 'And how long does it take?', picks: ['30 min', '1 hour', '2 hours', 'Not sure'] })],
  ['often', v => v.known.often || v.repeat, () => ({ q: 'Does it come round again?', picks: ['Just once', 'Every day', 'Every week', 'Every month', 'Every year'] })],
];
const missing = v => STEPS.find(([, has]) => !has(v));
function wonder(before = '') {
  const m = chat().making, step = missing(m.v); if (!step) return put1();
  const { q, picks } = step[2](m.v); m.now = { q, chips: [...picks.map(sayChip), ...(step[0] !== 'title' && step[0] !== 'date' ? [chip('Just add it', () => { me('Just add it'); put1(); })] : []), chip('Never mind', () => answer('Never mind'))] };
  bot(`${before} ${q}`.trim(), m.now.chips);
}
function put1() {
  const { v } = chat().making; chat().making = null;
  const when1 = first(tidyWhen({ date: v.date || today(), days: v.days, time: v.time, end: v.end, repeat: v.repeat, every: v.every, on: v.on })), id = newId('plan'), busy = eventsOn(when1.date).filter(p => p.time && when1.time && p.time < (when1.end || addMinutes(when1.time, 60)) && (p.end || addMinutes(p.time, 60)) > when1.time);
  change([{ id, patch: { type: 'plan', title: v.title.slice(0, 120), goal: '', ...when1 } }]);
  const often = inWords(when1), what = [when1.time ? (when1.end ? `${when1.time}–${when1.end}` : `at ${when1.time}`) : 'all day', when1.days > 1 && `${when1.days} days`, often && often.charAt(0).toLowerCase() + often.slice(1)].filter(Boolean).join(', ');
  bot(`“${v.title}” is in your calendar: ${dayName(when1.date)}, ${what}.${busy.length ? ` Mind you, “${busy[0].title}” is at ${busy[0].time} that day.` : ''}`, [chip('Change it', () => { const p = planBy(id); if (p) openPlan(p, p.date); else bot('That one is gone already.'); }), chip('See the day', () => { ui.view = 'calendar'; ui.date = when1.date; ui.month = monthStart(when1.date); ui.threefrom = ''; requestRender(); scrollTo(0, 0); }), UNDO()], 'party');
}
// An answer to one of those questions.
function fillIn(t) {
  const m = chat().making, v = m.v, at = missing(v)?.[0], low = clean(t), r = read(t, { now: today(), things: items(), levels: settings().words || [] });
  if (r.do === 'crisis') { chat().making = null; return respond(t); }
  if (stop(t) || /^undo\b/.test(low)) { chat().making = null; return bot('Okay, nothing was added.'); }
  if (/^(just )?(add|save) it\b|^that's (all|it|fine)\b/.test(low) && v.title) return put1();
  if (at === 'title') { v.title = t.slice(0, 120); return wonder(); }
  const x = details(low, today()), d = when(x.rest, today()), c = x.time ? { time: x.time } : clock(d ? d.rest : x.rest), got = [];
  if (d?.loose && !x.date && at === 'date') return bot(`Which day in ${fmt(d.date, { month: 'long' })}? You can say “the 14th” or “${Number(d.date.slice(8)) - 10} ${fmt(d.date, { month: 'long' })}”.`, m.now.chips);
  if (x.date || (d && !d.loose)) { v.date = x.date || d.date; got.push('date'); }
  const bare = at === 'time' && low.match(/^(?:at |around |about )?(\d{1,2})$/), part = (at === 'time' || got.length) && partOfDay(low), time = c?.time || (bare && Number(bare[1]) < 24 ? clock(`at ${bare[1]}`)?.time : '') || part;
  if (time) { v.time = time; got.push('time'); } else if (x.allday || (at === 'time' && (no(t) || skip(t) || /\b(no time|any ?time|whenever|whole day)\b/.test(low)))) { Object.assign(v, { time: '', end: '' }); v.known.time = v.known.long = true; got.push('time'); }
  if (x.days) { v.days = x.days; v.known.time = v.known.long = true; got.push('long'); }
  const mins = x.mins || v.mins || (at === 'long' && /^(?:about |around )?(an?|one|two|three|four|\d)? ?(?:hour|hr)s?$/.test(low) ? ({ two: 2, three: 3, four: 4 }[low.match(/two|three|four/)?.[0]] || Number(low.match(/\d/)?.[0]) || 1) * 60 : 0);
  if (x.end && v.time && x.end > v.time) { v.end = x.end; got.push('long'); } else if (mins && v.time) { v.end = addMinutes(v.time, mins); v.mins = 0; got.push('long'); } else if (x.mins) { v.mins = x.mins; got.push('long'); } else if (at === 'long' && (no(t) || skip(t) || /\b(not sure|no idea|depends)\b/.test(low))) { v.known.long = true; got.push('long'); }
  if (x.repeat) { Object.assign(v, { repeat: x.repeat, every: x.every || 1, on: x.on || [] }); got.push('often'); } else if (at === 'often' && (no(t) || skip(t) || /\b(once|one.?off|only this)\b/.test(low))) { v.known.often = true; got.push('often'); } else if (at === 'often' && yes(t)) return bot('How often?', m.now.chips.slice(1));
  if (got.length) { m.misses = 0; return wonder(); }
  // Something else altogether: do that first, then come back to it.
  if (!['lost', 'chat', 'plan'].includes(r.do)) { const keep = chat().making; chat().making = null; respond(t); chat().making = keep; return bot(`Back to “${v.title}”. ${m.now.q}`, m.now.chips); }
  if (++m.misses > 1) { m.misses = 0; if (v.date) { v.known = { time: true, long: true, often: true }; return put1(); } }
  bot('I didn’t catch that. Pick one of these, or say it another way.', m.now.chips, 'wait');
}
function rate(date, n) { change([{ id: 'day:' + date, patch: { type: 'day', date, rating: n } }]); return `${date === today() ? 'Today' : fmt(date, { weekday: 'long' })} is ${levelName(n).toLowerCase()}.`; }
function note(text) { const id = 'day:' + today(), old = get(id)?.note; change([{ id, patch: { type: 'day', date: today(), note: (old ? old + '\n' : '') + text.slice(0, 2000) } }]); return 'Written in today’s note.'; }

// ---------- what Bao knows ----------
const sum = (days, f) => days.reduce((t, d) => t + f(d), 0);
function week(from) {
  const days = range(from, addDays(from, 6)).filter(d => d <= today()), rated = days.map(ratingOf).filter(Boolean), plans = days.flatMap(d => plansOn(d).filter(canTick).map(p => isDone(p, d)).filter(done => done || d < today()));
  return { days, rated, mood: rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0, steps: (act('goals.steps') || []).filter(s => s.done >= days[0] && s.done <= days.at(-1)), plans: plans.length, kept: plans.filter(Boolean).length, study: sum(days, d => act('study.on', d) || 0), active: days.filter(d => pointsOn(d) > 0).length };
}
function feedback() {
  const w = week(addDays(today(), -6)), p = week(addDays(today(), -13)), out = [];
  if (w.steps.length) out.push(`You finished ${w.steps.length === 1 ? `“${w.steps[0].title}”` : count(w.steps.length, 'goal step')}.`);
  if (w.study) out.push(`${length(w.study)} of study${p.study ? (w.study > p.study ? `, up from ${length(p.study)}` : w.study < p.study * 0.7 ? `, down from ${length(p.study)}` : ', about the same as the week before') : ''}.`);
  if (w.active) out.push(`You trained on ${count(w.active, 'day')}.`);
  if (w.plans) out.push(`${w.kept} of ${count(w.plans, 'plan')} done.`);
  if (w.rated.length > 1) out.push(`Your days averaged ${levelName(Math.round(w.mood)).toLowerCase()}${p.rated.length > 1 && Math.abs(w.mood - p.mood) >= 0.5 ? `, ${w.mood > p.mood ? 'better' : 'lower'} than the week before` : ''}.`);
  const advice = !out.length ? 'I don’t have much from this week yet. Rate a day or tick something and I’ll have opinions.' : w.plans >= 5 && w.kept / w.plans < 0.5 ? 'More than half the plans slipped. I’d plan fewer and keep them.' : w.mood && w.mood < 2.5 ? 'It looks like a heavy week. Go gently on the next one.' : !w.steps.length && !w.study && items().steps.length ? 'The long-term goals were quiet. One small step would wake them up.' : w.steps.length || w.study >= 120 ? 'That’s real movement. I’m puffing up.' : 'Steady. I like steady.';
  return [...out, advice].join(' ');
}
const nextSteps = () => journeys().filter(g => !g.done).map(g => ({ g, s: status(g).next })).filter(x => x.s).sort((a, b) => (a.s.date || '9').localeCompare(b.s.date || '9'));
const dayChips = pick => range(today(), addDays(today(), 6)).map(d => chip(d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : fmt(d, { weekday: 'long' }), () => pick(d)));

// ---------- talking for fun ----------
const subjects = () => topics(can('goals.steps') ? journeys().filter(g => !g.done && g.area === 'move').map(g => g.title) : []);
const topicChips = () => [mem() && MEET.some(q => q.open()) && chip('Get to know me', () => meet()), ...subjects().sort((a, b) => liking('topic:' + b.id) - liking('topic:' + a.id)).map(t => chip(t.name, () => topic(t.id))), chip('Rock, paper, scissors', () => game())];
// Questions come round in turn and are remembered on this visit, so you don't get the same one twice in a row.
function topic(id, before = '') {
  const c = chat(), t = subjects().find(x => x.id === id);
  if (!t) return bot('What do you fancy?', topicChips()); // its goal is finished or gone
  const i = c.used['topic' + id] ?? Math.floor(Math.random() * t.asks.length), a = t.asks[i % t.asks.length];
  c.used['topic' + id] = i + 1; c.topic = { id, a };
  bot(`${before} ${a.q}`.trim(), [...a.picks.map(([l, r]) => chip(l, () => { me(l); told(r); })), chip('Something else', () => { enjoy('topic:' + id, -1); c.topic = null; bot('What do you fancy?', topicChips()); })]);
}
function told(reply, text) {
  const c = chat(), { id, a } = c.topic || {};
  c.topic = null;
  const got = text && mem() ? learn(text, today()) : [];
  if (got.length) { chat().undo = hold(got); reply += ' And I’ll remember that.'; }
  if (id === 'ask') return bot(reply, [got.length > 0 && chip('Forget that', undo), chip('Let’s chat', () => bot('What do you fancy?', topicChips())), sayChip('What’s next?')], 'love');
  // Something you say about yourself on the way is remembered, and he says so.
  bot(`${reply} ${MORE[c.log.length % MORE.length]}`, [chip('Go on', () => { enjoy('topic:' + id, 1); topic(id); }), got.length > 0 && chip('Forget that', undo), chip('New topic', () => bot('What do you fancy?', topicChips())), text && a?.keep && chip('Keep it in today’s note', () => bot(note(text), [UNDO()]))], 'love');
}
function game(before = '') {
  bot(`${before} Rock, paper or scissors?`.trim(), Object.keys(GAMES).map(mine => chip(mine.replace(/^./, x => x.toUpperCase()), () => {
    const his = ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)], c = chat(), s = (c.score ||= [0, 0]), won = GAMES[his].toLowerCase() === mine, tie = his === mine;
    me(mine.replace(/^./, x => x.toUpperCase())); if (!tie) s[won ? 0 : 1]++;
    bot(`${his.replace(/^./, x => x.toUpperCase())}! ${tie ? 'A tie. We think alike.' : won ? 'You win. I have no fingers, so I want that noted.' : 'I win! I’ve been practising in the steamer.'} ${s[0]} to you, ${s[1]} to me.`, [chip('Again', () => game()), chip('Enough', () => bot('Good game. Well, a game.'))], tie ? 'happy' : won ? 'wait' : 'party');
  })));
}

// ---------- knowing you ----------
const mem = () => can('memory.list'), liking = key => (mem() ? taste(key) : 0);
const myName = () => (mem() && known('name')[0]?.value) || '';
// The kinds you laughed at come up more often. None ever disappears completely.
function joke(before = '') {
  const c = chat(), all_ = { ...JOKES, silly: LINES.joke }, kinds = Object.keys(all_).filter(k => k !== c.notjoke), weigh = k => Math.max(0.3, 1 + liking('joke:' + k));
  let at = Math.random() * kinds.reduce((t, k) => t + weigh(k), 0), kind = kinds.find(k => (at -= weigh(k)) < 0) || kinds[0];
  const i = c.used['joke' + kind] ?? Math.floor(Math.random() * all_[kind].length);
  c.used['joke' + kind] = i + 1; c.notjoke = '';
  bot(`${before} ${all_[kind][i % all_[kind].length]}`.trim(), [chip('Ha! Another', () => { enjoy('joke:' + kind, 1); joke(); }), chip('Not my kind', () => { enjoy('joke:' + kind, -1); c.notjoke = kind; joke('Noted. How about this?'); })], 'party');
}
const KEPT = { name: f => `${f.value}. Good name. I’ll use it.`, birthday: () => 'I’ve written it down. I’ll practise the song.', person: f => `${f.value}. I’ll remember that.`, like: () => 'Good to know. I’ll remember.', dislike: () => 'Understood. I’ll remember.', avoid: (f, got) => `I’ll remember, and leave ${/^(vegetarian|vegan|pescatarian)$/.test(f.value) ? 'what doesn’t fit' : list((got || [f]).map(x => x.value))} out when I plan meals. I only know ingredient names though, so do check labels.`, fact: () => 'I’ll keep that safe.', word: f => `Got it. When you say “${f.who}”, I’ll do that.` };
function keepFacts(got, text) {
  chat().undo = hold(got);
  bot(KEPT[got.at(-1).kind](got.at(-1), got), [chip('Forget that', undo), got[0].kind === 'fact' && chip('Today’s note too', () => bot(note(text), [UNDO()])), chip('What you know', () => answer('What do you know about me?'))], 'love');
}
const seeAll = () => chip('See it all', () => { ui.view = 'bao'; ui.baotab = 'memory'; requestRender(); scrollTo(0, 0); });
const nothing = ['I don’t know that yet. Tell me, and I will.', [chip('Get to know me', () => meet())]];
const RECALL = {
  know: () => { const l = facts(); return l.length ? [`${l.slice(-6).map(f => say(f)).join('. ')}.${l.length > 6 ? ` And ${l.length - 6} more.` : ''}`, [seeAll()]] : ['Not much yet. Tell me things like “I love mangoes” or “my cat is called Miso”.', [chip('Get to know me', () => meet())]]; },
  forgetall: () => { ui.forgetting = true; return ['I can do that. It’s on the page where you see it all, so you can look first.', [seeAll()]]; },
  forget: ({ text }) => { const q = clean(text), l = facts().filter(f => clean(`${say(f)} ${f.value} ${f.who}`).includes(q)); if (!l.length) return [`I don’t have anything about “${cut(text, 40)}”.`, [seeAll()]]; if (l.length > 1) return ['Which one?', [...l.slice(0, 4).map(f => chip(cut(say(f), 44), () => { chat().undo = erase([f.id]); bot('Forgotten.', [chip('Undo', restore)]); })), seeAll()]]; const gone = say(l[0]); chat().undo = erase([l[0].id]); return [`Forgotten: ${gone}.`, [chip('Undo', restore)]]; },
  meet: () => { setTimeout(() => meet(), 0); return null; },
  name: () => (myName() ? [`You’re ${myName()}. I’d know you anywhere.`] : nothing),
  birthday: () => { const f = known('birthday')[0]; if (!f) return nothing; const y = today().slice(0, 4), d = `${y}-${f.value}` < today() ? `${Number(y) + 1}-${f.value}` : `${y}-${f.value}`; return [d === today() ? 'Today! Happy birthday!' : `${say(f).replace(/^Your birthday: /, 'It’s ')}, ${away(d)}.`]; },
  list: ({ kind }) => { const l = known(kind); return l.length ? [`${l.slice(0, 8).map(f => f.said).join('. ')}.`, [seeAll()]] : nothing; },
  who: ({ text }) => { const l = known('person', text); return l.length ? [`${list(l.map(f => f.value))}.`] : nothing; },
  person: ({ text }) => { const f = known('person').find(x => clean(x.value).split(' ').includes(clean(text))); return f ? [`${f.value} is your ${f.who}.`] : nothing; },
};
const restore = () => { const u = chat().undo; if (!u) return; chat().undo = null; u(); bot('It’s back. I remember again.'); };
// Getting to know you: only asks what he doesn't know yet, and any of it can be skipped.
const MEET = [
  { open: () => !known('name').length, q: 'What shall I call you?', hear: t => { const got = learn(t, today()); return got.length ? got : /^[\p{L}][\p{L}' -]{0,28}$/u.test(t) && t.split(' ').length < 4 ? learn(`call me ${t}`, today()) : []; } },
  { open: () => !known('like').length, q: 'What’s something you love? A food, a place, anything.', hear: t => { const got = learn(t, today()); return got.length ? got : [{ kind: 'like', value: t, said: `You like ${t.charAt(0).toLowerCase() + t.slice(1)}` }]; } },
  { open: () => !known('avoid').length && !chat().eatsall, q: 'Is there anything you don’t eat? I’ll keep it out of your meal plans.', picks: [['I eat everything', () => { chat().eatsall = true; }], ['I’m vegetarian'], ['I’m vegan']], hear: t => { const got = learn(t, today()); return got.length ? got : learn(`I don't eat ${t.replace(/^no /i, '')}`, today()); } },
  { open: () => !known('person').length, q: 'Who’s someone important to you? Like “my sister Mina”.', hear: t => { const got = learn(t, today()), turn = t.match(/^([\p{L}'-]+),? (?:is )?my ([\p{L} ]+)$/u), plain = t.match(/^my ([\p{L} ]+?),? ([\p{L}'-]+)$/u); return got.length ? got : turn ? learn(`my ${turn[2]} is called ${turn[1]}`, today()) : plain ? learn(`my ${plain[1]} is called ${plain[2]}`, today()) : []; } },
  { open: () => !known('birthday').length, q: 'When’s your birthday? Day and month is plenty.', hear: t => { const got = learn(t, today()); return got.length ? got : learn(`my birthday is ${t}`, today()); } },
];
function meet(before = '', from = 0) {
  const c = chat(), i = MEET.findIndex((q, n) => n >= from && q.open());
  if (i < 0) { c.topic = null; return bot(`${before} That’s all I wanted to ask. You can tell me more any time, and it’s all on the About you page.`.trim(), [seeAll(), chip('New topic', () => bot('What do you fancy?', topicChips()))], 'love'); }
  const q = MEET[i];
  c.topic = { id: 'me', i, misses: 0 };
  bot(`${before} ${q.q}`.trim(), [...(q.picks || []).map(([l, run]) => chip(l, () => { me(l); if (run) { run(); return meet('My favourite answer.', i + 1); } met(l); })), chip('Skip', () => meet('No problem.', i + 1)), chip('That’s enough', () => { c.topic = null; bot('Okay. It was nice getting to know you.', [seeAll()]); })]);
}
function met(text) {
  const c = chat(), { i } = c.topic, got = MEET[i].hear(text.replace(/[.!]+$/, '').trim());
  if (got.length) { c.undo = hold(got); return meet(KEPT[got.at(-1).kind](got.at(-1), got), i + 1); }
  if (c.topic.misses++) return meet('I still don’t follow, so let’s leave that one.', i + 1);
  bot('I didn’t catch that. Could you say it more simply?', [chip('Skip', () => meet('No problem.', i + 1))], 'wait');
}
// Brings up something you told him earlier, one thing at a time and in turn.
function mention() {
  const c = chat(), l = mem() ? facts().filter(f => ['person', 'like'].includes(f.kind) && !f.hush) : [];
  if (!l.length) return null;
  const i = c.used.mention ?? Math.floor(Math.random() * l.length), f = l[i % l.length];
  c.used.mention = i + 1;
  const hush = () => { set(f.id, { hush: true }); c.topic = null; bot('Of course. I won’t bring it up again.', [], 'love'); };
  const a = f.kind === 'person' ? { q: `How’s ${f.value} doing?`, picks: [['Good', `I’m glad. Say hello to ${f.value} from me.`], ['Not so great', 'I’m sorry. I hope it gets easier. You can write about it here if you want to.']], any: [`Thanks for telling me. Say hello to ${f.value} from me.`] } : { q: `I was thinking about something you told me: ${f.said.charAt(0).toLowerCase() + f.said.slice(1)}. Any of that lately?`, picks: [['Yes!', 'Good. More of that, please.'], ['Not lately', 'Then you’re due some. Put it in the calendar before the week fills up.']], any: ['I like hearing about it.'] };
  return { q: a.q, set: () => { c.topic = { id: 'ask', a }; }, chips: [...a.picks.map(([x, r]) => chip(x, () => { me(x); told(r); })), chip('Don’t ask about this', hush)] };
}
const hello = () => { const n = myName(), b = mem() && known('birthday')[0]?.value === today().slice(5); return b ? `Happy birthday${n ? `, ${n}` : ''}! I’ve been holding this in since midnight.` : `Hello${n ? `, ${n}` : ''}!`; };

const ANSWERS = {
  talk: () => { const x = mention(); if (x) { x.set(); return [`I’d love that. ${x.q}`, [...x.chips, chip('Something else', () => { chat().topic = null; bot('What do you fancy?', topicChips()); })]]; } return ['I’d love that. Pick something, or just answer however you like.', topicChips()]; },
  game: () => { setTimeout(() => game(), 0); return ['Oh, I’m ready.']; },
  cook: () => { const l = act('meals.home') || []; return [l.length ? (l[0].need.length ? `Closest is ${l[0].m.title}. You have ${l[0].have} of ${l[0].total} things, and need ${list(l[0].need.slice(0, 3))}.` : `${list(l.filter(x => !x.need.length).slice(0, 3).map(x => x.m.title))}. Everything for ${l.filter(x => !x.need.length).length > 1 ? 'those' : 'that'} is at home.`) : 'I can’t match a meal to your kitchen yet. Give a meal its ingredients, and tell Food what’s at home.', [go('Open Meals', 'meals')]]; },
  help: () => [`I can look things up and change them. Try “what’s next”, “how’s my week”, “rate today good”, “remind me to call Sam on Tuesday at 3pm”, “move the CV step to March”, “finished enrolling”, “add milk to my shopping list”, “ran 30 minutes” or “start studying”.${mem() ? ' I remember things too: “I love mangoes”, or “when I say busy, I mean what’s on tomorrow”.' : ''} If I don’t understand, I’ll say so.`, [sayChip('What’s next?'), chip('Weekly check-in', () => startCheckin())]],
  day: ({ date = today() }) => { const plans = eventsOn(date).filter(p => !isDone(p, date)), due = (act('goals.steps') || []).filter(s => s.date === date && !s.done && !s.loose), all = [...plans.map(p => (p.time ? `${p.time} ` : '') + p.title), ...due.map(s => s.title)]; return [all.length ? `${dayName(date).replace(/^./, c => c.toUpperCase())}: ${list(all.slice(0, 6))}${all.length > 6 ? ` and ${all.length - 6} more` : ''}.` : `Nothing planned ${date === today() ? 'for the rest of today' : 'for ' + dayName(date)}. Suspiciously peaceful.`, all.length ? [] : [sayChip('What’s next?')]]; },
  next: () => { const plans = plansOn(today()).filter(p => !isDone(p, today())), n = nextSteps()[0]; if (plans.length) return [`First today: ${plans[0].title}${plans[0].time ? ` at ${plans[0].time}` : ''}.${n ? ` After that, ${n.s.title} for ${n.g.title}.` : ''}`, [chip('Done it', () => bot(finish({ ...plans[0], kind: 'plan', date: today() }), [UNDO()], 'party'))]]; if (!n) return ['You have no open steps. Either you’re finished or we need a new goal.', [go('Open Goals', 'goals')]]; return [`${n.s.title}, for ${n.g.title}${n.s.date ? n.s.date < today() ? `. It was due ${away(n.s.date)}, so this is a good day for it` : `. It’s due ${n.s.loose ? 'by the end of ' + fmt(n.s.date, { month: 'long' }) : away(n.s.date)}` : ''}.`, [chip('Put it on a day', () => bot('Which day?', dayChips(d => bot(plan(n.s.title, d), [UNDO()])))), can('study.start') && n.g.area === 'education' && chip('Study now', () => act('study.start', { goal: n.g.id, step: n.s.id }))]]; },
  week: () => [feedback(), [chip('Do the check-in', () => startCheckin())]],
  study: ({ goal }) => { if (!can('study.on')) return ['The study clock is switched off in Settings.']; const w = sum(range(weekStart(today()), today()), d => act('study.on', d)); return [goal ? `${length(studiedFor(goal.id))} on ${goal.title} so far.` : w ? `${length(w)} this week${aim() ? ` of the ${length(aim())} you’re after` : ''}.` : 'Nothing yet this week. Ten minutes makes a bun.', [chip('Start a session', () => act('study.start', { goal: goal?.id || '' }))]]; },
  train: () => { const d = range(weekStart(today()), today()).filter(x => pointsOn(x)); return [d.length ? `${count(d.length, 'training day')} this week, ${sum(d, pointsOn)} points.` : 'No training logged this week. Tell me something like “walked 20 minutes” and I’ll log it.']; },
  food: () => { if (!can('food.total')) return ['The food part is switched off in Settings.']; if (!counting()) return ['We’re not counting kcal, so I don’t know. I can tell you what you could cook, though.', [sayChip('What can I cook?')]]; const k = act('food.total', today()).kcal; return [k ? `About ${Math.round(k).toLocaleString()} kcal logged today${settings().kcal ? ` of ${settings().kcal.toLocaleString()}` : ''}.` : 'Nothing logged to eat today.', [go('Open Food', 'shopping')]]; },
  until: ({ goal, date }) => { if (goal) { const g = get(goal.id); return [g.due ? `${g.title}: ${g.loose ? fmt(g.due, { month: 'long', year: 'numeric' }) : fmt(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}, ${away(g.due)}.` : `${g.title} has no date yet, so: whenever you like.`]; } if (date) return [`${fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} is ${away(date)}.`]; return ['Until what? Give me a goal’s name or a date.', items().goals.slice(0, 4).map(g => chip(g.title, () => bot(...ANSWERS.until({ goal: g }))))]; },
  late: () => { const l = nextSteps().filter(x => x.s.date && x.s.date < today()); return [l.length ? `${list(l.slice(0, 3).map(x => `“${x.s.title}”`))} ${l.length === 1 ? 'is' : 'are'} past the date. No drama, we can move ${l.length === 1 ? 'it' : 'them'}.` : 'Nothing is overdue. I checked behind the sofa too.', l.length ? [chip('Sort it out', () => startCheckin('late'))] : []]; },
  goals: () => { const g = journeys().filter(x => !x.done); return [g.length ? g.slice(0, 6).map(x => { const s = status(x); return `${x.title}: ${s.steps.length ? `${s.done.length} of ${s.steps.length} steps, ` : ''}${s.word.toLowerCase()}`; }).join('\n') : 'No goals yet.', [go('Open Goals', 'goals')]]; },
};
const MOODS = { thanks: 'love', ill: 'wait', panic: 'wait', sad: 'wait', angry: 'wait', tired: 'nap', stuck: 'wait', joke: 'party', love: 'love', happy: 'party', bye: 'nap' };
const FOLLOW = {
  ill: () => lighten(), tired: () => lighten(), panic: () => [sayChip('What’s next?'), ...lighten()], stuck: () => [can('study.start') && chip('Ten minutes, go', () => act('study.start', { goal: nextSteps().find(x => x.g.area === 'education')?.g.id || '', minutes: 10 })), sayChip('What’s next?')],
  angry: t => [chip('Put it in today’s note', () => bot(note(t), [UNDO()]))], happy: t => [chip('Put it in today’s note', () => bot(note(t), [UNDO()])), chip('Rate today great', () => bot(rate(today(), 5), [UNDO()], 'party'))], sad: t => [chip('Write it in today’s note', () => bot(note(t), [UNDO()]))], rude: () => [sayChip('Help')], hello: () => [sayChip('What’s next?'), sayChip('How’s my week?'), chip('Weekly check-in', () => startCheckin())],
};
// Moves what's left of today to tomorrow.
function lighten() {
  const left = plansOn(today()).filter(p => !p.repeat && canTick(p) && !p.shared && !isDone(p, today()));
  return left.length ? [chip(`Move today’s ${left.length === 1 ? 'plan' : count(left.length, 'plan')} to tomorrow`, () => { change(left.map(p => ({ id: p.id, patch: { date: addDays(today(), 1) } }))); bot(`Done. ${left.length === 1 ? `“${left[0].title}”` : 'They’re'} tomorrow’s problem now. Today is clear.`, [UNDO()]); })] : [];
}

// ---------- answering ----------
function respond(typed) {
  const c = chat(), lost = c.lost, make = t => read(t, { now: today(), things: items(), levels: settings().words || [] });
  let raw = typed, r = make(typed);
  c.lost = '';
  if (mem() && r.do !== 'crisis') {
    raw = swap(typed, known('word'));
    if (raw !== typed) { r = make(raw); if (r.do === 'crisis') return reply(r, raw); }
    const back = recall(raw), got = back || (r.do === 'chat' && ['ill', 'panic', 'sad', 'angry'].includes(r.id)) || !['lost', 'chat', 'ask', 'note'].includes(r.do) ? [] : learn(raw, today());
    if (back) { const said = RECALL[back.do](back); return said && bot(...said); }
    if (got.length) return keepFacts(got, raw);
  }
  reply(r, raw);
  if (r.do === 'lost') c.lost = raw.length <= 60 ? raw : '';
  // You said it another way and that worked: offer to learn the first way.
  else if (mem() && lost && r.do === 'ask' && !['help', 'talk', 'game'].includes(r.id)) { const last = c.log.findLast(m => m.who === 'bao'), word = { kind: 'word', who: clean(lost), value: raw, said: `“${lost}” means “${raw}”` }; last.chips.push(chip(`“${cut(lost, 24)}” means this`, () => { c.undo = hold([word]); bot(KEPT.word({ who: lost }), [chip('Forget that', undo)], 'love'); })); }
}
function reply(r, raw) {
  const choose = (x, others, run, say) => { if (x && !others?.some(o => o.score === x.score)) return bot(...run(x)); bot(say, [x, ...(others || [])].filter(Boolean).slice(0, 4).map(o => chip(cut(o.title, 44), () => bot(...run(o))))); };
  switch (r.do) {
    case 'crisis': return bot('I’m really glad you said it. I’m only a dumpling in an app, so please don’t stay alone with this one. If you could be in danger right now, call your local emergency number. Otherwise, call or message someone you trust, or find a free helpline for your country at findahelpline.com. Nothing in here matters more than you do.', [], 'wait');
    case 'undo': return undo();
    case 'checkin': return startCheckin();
    case 'study': return can('study.start') ? act('study.start', { goal: r.goal?.id || ui.study?.goal || '', minutes: r.minutes || 25 }) : bot('The study clock is switched off in Settings.');
    case 'note': return bot(note(r.text), [UNDO()]);
    case 'move': {
      if (!r.item) return bot(`I couldn’t find “${cut(r.text || 'that')}” in your steps or plans. Try a word from its name.`, [sayChip('What’s next?')]);
      if (!r.date) return bot(`Move “${r.item.title}” to when?`, [chip('Tomorrow', () => bot(move(r.item, addDays(today(), 1)), [UNDO()])), chip('Next week', () => bot(move(r.item, addDays(weekStart(today()), 7)), [UNDO()])), chip('Next month', () => bot(move(r.item, monthEnd(addMonths(today(), 1)), true), [UNDO()]))]);
      return choose(r.item, r.others, x => [move(x, r.date, r.loose), [UNDO()]], 'Which one do you mean?');
    }
    case 'done': if (!r.item) return bot(`Well done! I can’t find “${cut(r.text)}” in your steps or plans though, so there’s nothing to tick.`, [chip('Put it in today’s note', () => bot(note(raw), [UNDO()]))]); return choose(r.item, r.others, x => [finish(x), [UNDO()], 'party'], 'Nice! Which one was it?');
    case 'rate': return bot(rate(r.date, r.level), [UNDO()], r.level > 3 ? 'party' : r.level < 3 ? 'wait' : 'happy');
    case 'shop': { if (!can('shopping.add')) return bot('The food part is switched off in Settings.'); const got = act('shopping.add', r.items.map(text => ({ text, source: 'bao', from: '' }))); return bot(`${got.added ? `${list(r.items.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)))} ${r.items.length === 1 ? 'is' : 'are'} on the list.` : ''}${got.home ? ` You already have ${got.home === r.items.length ? 'that' : 'some of it'} at home.` : !got.added ? 'That’s already on the list.' : ''}`.trim(), [go('See the list', 'shopping')]); }
    case 'train': if (!can('training.days')) return bot('Training is switched off in Settings.'); change([{ id: newId('workout'), patch: { type: 'workout', date: r.date, kind: r.kind, minutes: Math.min(1440, Math.max(1, r.minutes)), effort: r.effort } }]); return bot(`${r.kind}, ${r.minutes} minutes, logged for ${dayName(r.date)}. I did one squat in solidarity.`, [UNDO()], 'party');
    case 'plan': return making(r, raw);
    case 'mode': change([{ id: 'settings', patch: { type: 'settings', mode: r.mode } }]); return bot(r.mode === 'dark' ? 'Lights off. I glow slightly, so I’ll be fine.' : 'Lights on!', [UNDO()]);
    case 'go': ui.view = { food: 'shopping', wardrobe: 'bao' }[r.to] || r.to; if (r.to === 'wardrobe') ui.baotab = 'wear'; return requestRender();
    case 'ask': return bot(...ANSWERS[r.id](r));
    case 'chat': if (r.id === 'joke') return joke(); if (r.id === 'hello' && (myName() || facts().length) && mem()) { const x = mention(); x?.set(); return bot(`${hello()} ${x ? x.q : ''}`.trim(), x ? [...x.chips, sayChip('What’s next?')] : FOLLOW.hello()); } if (r.id === 'time') return bot(`It’s ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} on ${fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })}.`); return bot(line(r.id), FOLLOW[r.id]?.(raw) || [], MOODS[r.id]);
    default: return bot(line(r.ask ? 'lostq' : 'lost') + (r.near.length ? ' Did you mean one of these?' : ''), [...r.near.map(x => chip(`Done: ${cut(x.title, 36)}`, () => bot(finish(x), [UNDO()], 'party'))), !r.ask && r.text.length > 2 && chip('Make it a plan', () => making({ title: r.text }, r.text)), !r.ask && r.text.length > 2 && chip('Save as a note', () => bot(note(r.text), [UNDO()])), sayChip('Help')], 'wait');
  }
}

// ---------- the weekly check-in ----------
// Each question: { ask, chips, hear(text) } where hear returns what to say back, or null when it didn't understand.
const thisWeek = () => 'checkin:' + weekStart(today());
function questions(only) {
  const q = [], w = week(addDays(today(), -6)), last = all('checkin').filter(c => c.id !== thisWeek() && c.finished).sort((a, b) => b.date.localeCompare(a.date))[0], save = patch => set(thisWeek(), { type: 'checkin', date: today(), ...patch });
  const take = (label, run) => chip(label, () => { me(label); next(run()); });
  if (!only) {
    q.push(() => ({
      ask: `${last?.block ? `Last time you said “${cut(last.block, 70)}” got in the way. ` : ''}So, how was this week overall?`, chips: LEVELS.map((_, i) => take(levelName(i + 1), () => { save({ rating: i + 1 }); return ['That sounds rough. I’m glad you still showed up here.', 'A low one. They pass, like steam.', 'A perfectly medium week.', 'Good! I had a feeling.', 'Great! I’m wobbling with pride.'][i]; })),
      hear: t => { const n = level(t, settings().words || []); if (!n) return null; save({ rating: n }); return n > 3 ? 'Love that.' : n === 3 ? 'Medium. Noted.' : 'Sorry it was like that. Thanks for telling me.'; },
    }));
    q.push(() => ({ say: feedback() }));
    for (const d of w.days.filter(x => !ratingOf(x)).slice(-3)) q.push(() => ({ ask: `${d === today() ? 'Today' : fmt(d, { weekday: 'long' })} has no colour yet. How was it?`, chips: [...LEVELS.map((_, i) => take(levelName(i + 1), () => rate(d, i + 1))), take('Skip', () => '')], hear: t => { const n = level(t, settings().words || []); return n ? rate(d, n) : null; } }));
  }
  const late = nextSteps().flatMap(({ g }) => stepsOf(g).filter(s => !s.done && s.date && s.date < today()).map(s => ({ id: s.id, title: s.title, also: g.title, kind: 'step' }))).slice(0, 4);
  for (const s of late) q.push(() => ({
    ask: `“${s.title}” slipped past its date. What shall we do?`, chips: [take('I did it', () => finish(s)), take('This week', () => move(s, addDays(today(), 6))), take('Next month', () => move(s, monthEnd(addMonths(today(), 1)), true)), take('No date for now', () => { change([{ id: s.id, patch: { date: '', loose: false } }]); return 'No date, no pressure. It’s still on the list.'; })],
    hear: t => { const d = when(clean(t), today()); return d && d.date >= today() ? move(s, d.date, d.loose) : /\b(did|done|finished|yes)\b/.test(clean(t)) ? finish(s) : null; },
  }));
  if (only) return q;
  const open = w.days.filter(d => d < today()).flatMap(d => plansOn(d).filter(p => !p.repeat && canTick(p) && !p.shared && !isDone(p, d)));
  if (open.length) q.push(() => ({
    ask: `${open.length === 1 ? `“${open[0].title}” didn’t happen` : `${count(open.length, 'plan')} didn’t happen: ${list(open.slice(0, 3).map(p => p.title))}${open.length > 3 ? ' and more' : ''}`}. Carry over?`, chips: [take('Move to tomorrow', () => { change(open.map(p => ({ id: p.id, patch: { date: addDays(today(), 1) } }))); return 'Moved to tomorrow.'; }), take('Let go', () => { change(open.map(p => ({ id: p.id, patch: { deleted: true } }))); return 'Gone. Lighter already. Say “undo” if that was too bold.'; }), take('Leave them', () => 'Left where they are.')],
    hear: t => { const d = when(clean(t), today()); if ((d && d.date >= today()) || yes(t)) { const to = d?.date >= today() ? d.date : addDays(today(), 1); change(open.map(p => ({ id: p.id, patch: { date: to } }))); return `Moved to ${dayName(to)}.`; } return no(t) ? 'Left where they are.' : null; },
  }));
  q.push(() => ({ ask: 'What’s one thing that went well? Tiny counts.', chips: [take('Skip', () => '')], open: true, hear: t => { if (skip(t) || no(t)) return 'That’s allowed. Showing up here was one.'; save({ win: t.slice(0, 500) }); return ['I’m keeping that one.', 'Yes! That goes on the fridge.', 'More of that, please.'][t.length % 3]; } }));
  q.push(() => ({
    ask: 'And what got in the way?', chips: ['Work', 'Tired', 'Phone', 'No motivation', 'Nothing much'].map(l => take(l, () => blocked(l))), open: true, hear: blocked,
  }));
  function blocked(t) { const b = block(t); if (b?.[0] !== 'none' && !skip(t)) save({ block: t.slice(0, 300), kind: b?.[0] || 'other' }); return b ? b[2] + (last?.kind && last.kind === b[0] && b[0] !== 'none' ? ' That’s two check-ins running, so let’s plan around it.' : '') : skip(t) ? 'Fair enough.' : 'I don’t have wise words for that one, but I’ve written it down so we can look back at it.'; }
  for (const { g, s } of nextSteps().slice(0, 3)) q.push(() => (get(s.id)?.done ? null : {
    ask: `For ${g.title}, next up is “${s.title}”. Put it on a day this week?`, chips: [...range(addDays(today(), 1), addDays(today(), 7)).map(d => take(fmt(d, { weekday: 'long' }), () => plan(s.title, d))), take('Not this week', () => 'Then it waits.')],
    hear: t => { const d = when(clean(t), today()); return d && !d.loose && d.date >= today() ? plan(s.title, d.date) : no(t) || skip(t) ? 'Then it waits.' : null; },
  }));
  if (can('study.start') && journeys().some(g => !g.done && g.area === 'education')) q.push(() => ({
    ask: aim() ? `Your study aim is ${length(aim())} a week. Keep it?` : 'Want a study aim for the week?', chips: [aim() && take('Keep it', () => 'Kept.'), ...[60, 120, 180, 300].filter(m => m !== aim()).map(m => take(length(m), () => study(m))), take(aim() ? 'No aim' : 'No thanks', () => (aim() ? study(0) : 'No aim, just vibes.'))].filter(Boolean),
    hear: t => { const m = clean(t).match(/(\d+(?:\.\d+)?)\s?(h|hour|hours|hrs|m|min|minutes)?\b/); if (m) return study(Math.min(3000, Math.round(Number(m[1]) * (/^m/.test(m[2] || '') ? 1 : 60)))); return yes(t) && aim() ? 'Kept.' : no(t) ? 'Fine by me.' : null; },
  }));
  const study = m => { change([{ id: 'settings', patch: { type: 'settings', studyAim: m } }]); return m ? `${length(m)} it is. I’ll warm up the steamer.` : 'No aim, just vibes.'; };
  return q;
}
function startCheckin(only) {
  if (!can('chat.view')) return;
  ui.view = 'bao'; ui.baotab = 'talk';
  const c = chat();
  c.topic = c.making = null;
  c.flow = { list: questions(only), i: 0, misses: 0, only };
  if (!c.flow.list.length) { c.flow = null; return bot('Nothing to sort out. Suspicious, but nice.'); }
  if (!only) c.log.push({ who: 'bao', text: 'Kettle’s on. Two minutes, and you can skip anything.', chips: [], mood: 'happy' });
  ask();
}
function ask(before = '') {
  const f = chat().flow;
  let said = before;
  while (f.i < f.list.length) {
    const q = f.list[f.i]();
    if (q?.say) said = `${said} ${q.say}`.trim();
    if (q?.ask) { f.now = q; f.misses = 0; if (said) chat().log.push({ who: 'bao', text: said, chips: [], mood: 'happy' }); return bot(q.ask, q.chips); }
    f.i++;
  }
  chat().flow = null;
  if (f.only) return bot(`${said} That’s everything sorted.`.trim(), [sayChip('What’s next?')]);
  set(thisWeek(), { type: 'checkin', date: today(), finished: true });
  const week = range(today(), addDays(today(), 7)).flatMap(d => plansOn(d).filter(p => !p.repeat && !isDone(p, d)).map(p => `${p.title} ${d === today() ? 'today' : 'on ' + fmt(d, { weekday: 'long' })}`));
  bot(`${said} That’s us done! ${week.length ? `Coming up: ${list(week.slice(0, 4))}.` : 'The week ahead is wide open.'} I’m proud of you. I’m also a bit damp.`.trim(), [go('See the calendar', 'calendar')], 'party');
}
function next(said) { chat().flow.i++; ask(said || ''); }

function answer(text) {
  const t = text.trim(), f = chat().flow;
  if (!t) return;
  me(t);
  if (chat().making) return fillIn(t);
  // Mid-chat, anything that isn't a clear request is an answer to his question.
  if (!f && chat().topic) { const r = read(t, { now: today(), things: items(), levels: settings().words || [] }); if (['lost', 'chat'].includes(r.do) && !['ill', 'panic', 'sad', 'angry', 'bye'].includes(r.id)) { if (chat().topic.id === 'me') { if (skip(t) || (no(t) && t.length < 12)) return meet('No problem.', chat().topic.i + 1); if (stop(t)) { chat().topic = null; return bot('Okay. It was nice getting to know you.'); } return met(t); } const { a } = chat().topic, pick = a.picks.find(([l]) => clean(l) === clean(t)); return told(pick ? pick[1] : a.any[t.length % a.any.length], t); } chat().topic = null; }
  if (!f) return respond(t);
  // In the middle of a question: the answer first, then anything else you might have meant.
  if (/^undo\b/i.test(t)) { undo(); return bot(f.now.ask, f.now.chips); }
  if (stop(t)) { chat().flow = null; return bot('Okay, we’ll leave it there. What we changed so far is saved.', [chip('Start again', () => startCheckin(f.only))]); }
  const r = read(t, { now: today(), things: items(), levels: settings().words || [] });
  if (r.do === 'crisis') { chat().flow = null; return respond(t); }
  const heard = f.now.hear(t);
  if (heard !== null) return next(heard);
  if (skip(t) || no(t)) return next('Skipped.');
  if (!['lost', 'chat'].includes(r.do) || (r.do === 'chat' && r.id !== 'happy')) { respond(t); if (chat().flow && ui.view === 'bao') bot(`Back to it: ${f.now.ask}`, f.now.chips); return; }
  if (++f.misses > 1) return next('I still don’t follow, so let’s move on. You can change it yourself any time.');
  bot('I didn’t catch that. Pick one of these, or say “skip”.', f.now.chips, 'wait');
}

// The one-line box on the calendar: same words, same answers, shown under it instead of in the chat.
const tell = text => { if (chat().flow || chat().topic || chat().making) return answer(text); me(text); respond(text); };
function quick() {
  const field = h('input', { k: 'tell', maxlength: 500, autocomplete: 'off', enterkeyhint: 'send', 'aria-label': `Tell ${baoName()}`, placeholder: chat().making ? 'Answer here, or tap one below' : 'Dentist Friday 3pm, or buy milk' }), last = ui.told && chat().log.findLast(m => m.who === 'bao');
  return h('div', { class: 'tell' }, h('form', { onsubmit: e => { e.preventDefault(); const t = field.value.trim(); field.value = ''; settle(field); if (!t) return; ui.told = true; tell(t); } }, field, h('button', { class: 'primary', 'aria-label': 'Send' }, '↑')),
    last && h('div', { class: 'told', role: 'status' }, h('p', {}, last.text), h('button', { class: 'quiet', 'aria-label': 'Close', onclick: () => { ui.told = false; requestRender(); } }, '×'), last.chips.length > 0 && h('div', { class: 'chips' }, last.chips.map((x, n) => h('button', { k: 'told' + n, onclick: () => x.run() }, x.label)))));
}

function view() {
  const c = chat();
  const x = !c.log.length && get(thisWeek())?.finished && mention();
  if (x) { x.set(); c.log.push({ who: 'bao', text: `${hello()} ${x.q}`, chips: [...x.chips, sayChip('What’s next?')], mood: 'happy' }); }
  if (!c.log.length) c.log.push({ who: 'bao', text: get(thisWeek())?.finished ? `${hello()} What do you need?` : `${hello()} Want to do the weekly check-in, or just talk?`, chips: [!get(thisWeek())?.finished && chip('Weekly check-in', () => startCheckin()), sayChip('What’s next?'), sayChip('How’s my week?'), sayChip('Let’s chat')].filter(Boolean), mood: 'happy' });
  const field = h('input', { k: 'chat', maxlength: 500, autocomplete: 'off', enterkeyhint: 'send', 'aria-label': `Message ${baoName()}`, placeholder: c.making ? 'Answer, or tap one above' : c.flow ? 'Answer, or say “skip”' : 'Ask, tell or boss me about' }), from = c.seen;
  c.seen = c.log.length;
  const latest = c.log.findLastIndex(m => m.who === 'bao');
  const box = h('div', { class: 'chatlog', role: 'log', 'aria-label': 'Conversation' }, c.log.map((m, i) => h('div', { class: `${m.who === 'me' ? 'mine' : 'his'}${i >= from ? ' new' : ''}` }, h('p', {}, m.text), i === latest && m.chips.length > 0 && h('div', { class: 'chips' }, m.chips.map((x, n) => h('button', { k: `chip${i}-${n}`, onclick: () => x.run() }, x.label))))));
  setTimeout(() => { box.scrollTop = box.scrollHeight; }, 0);
  return h('div', { class: 'chat' }, h('div', { class: 'chatbao' }, bao(c.log[latest]?.mood || 'happy')), box,
    h('form', { class: 'row steps-add', onsubmit: e => { e.preventDefault(); const t = field.value; field.value = ''; settle(field); answer(t); } }, field, h('button', { class: 'primary' }, 'Send')));
}

register({
  id: 'chat', name: 'Chat and check-in', about: 'Ask for things in your own words, and look back once a week. No AI, nothing leaves the app.',
  actions: { 'chat.view': view, 'chat.quick': quick, 'chat.say': answer, 'chat.checkin': () => { startCheckin(); return true; }, 'chat.checked': d => !!get('checkin:' + weekStart(d))?.finished },
  insights() {
    const last = all('checkin').filter(c => c.finished).sort((a, b) => b.date.localeCompare(a.date)), same = last.length > 1 && last[0].kind && last[0].kind === last[1].kind && last[0].kind !== 'other';
    return [...(same ? [{ weight: 3, text: `“${last[0].block}” got in the way in your last two check-ins.` }] : []), ...(last[0]?.win ? [{ weight: 1, text: `From your last check-in, what went well: ${last[0].win}` }] : [])];
  },
});
