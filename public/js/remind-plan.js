// Works out the coming notifications from what's in the app. The server only ever gets this finished list.
import { addDays, weekday, fmt } from './dates.js';
import { canTick } from './plan-dates.js';

// When a reminder may come: m is minutes before it starts, d is days before (d0 is that same morning), e is the evening before.
export const BELLS = [['m0', 'When it starts'], ['m10', '10 min before'], ['m30', '30 min before'], ['m60', '1 hour before'], ['m120', '2 hours before'], ['d0', 'That morning'], ['e1', 'The evening before'], ['d1', 'The day before'], ['d3', '3 days before'], ['d7', 'A week before'], ['d14', '2 weeks before'], ['d30', 'A month before']];
const EVENING = '18:00', FURTHEST = 30, bellName = b => BELLS.find(([v]) => v === b)[1];
// Which ones fit: something without a time can't be counted down to the minute.
export const bellsFor = timed => BELLS.filter(([v]) => timed || v[0] !== 'm');
const own = p => (Array.isArray(p.bells) ? bellsFor(p.time).map(([v]) => v).filter(v => p.bells.includes(v)) : []);
// What you get without choosing anything for this one.
const usual = (p, k) => [...(p.time && k.plans.on ? ['m' + k.plans.before] : []), ...(p.repeat === 'yearly' && k.ahead.on ? ['d' + k.ahead.days] : [])];
export const usualName = (p, saved) => usual(p, setup(saved)).map(bellName).join(' and ') || 'Only in the morning list';

export const KINDS = [
  { id: 'plans', name: 'Plans with a time', about: 'Just before they start', on: true, before: '10' },
  { id: 'ahead', name: 'Birthdays and yearly things', about: 'In time to find a card. The hour also counts for every reminder that comes days early', on: true, at: '09:00', days: '7' },
  { id: 'morning', name: 'Morning list', about: 'What’s on today, if anything is', on: true, at: '08:00' },
  { id: 'steps', name: 'Goal steps', about: 'When a step’s date is close', on: true, at: '09:00', days: '1' },
  { id: 'checkin', name: 'Weekly check-in', about: 'Two minutes to look back and plan', on: true, at: '17:00', day: '0' },
  { id: 'shared', name: 'Shared things', about: 'When someone adds, changes or shares something, or wants to connect', on: true }, // sent by the database, see reminders.sql
  { id: 'rate', name: 'Rate the day', about: 'Only if you haven’t yet', on: false, at: '20:30' },
  { id: 'study', name: 'Time to study', about: 'On the days you choose, unless you already have', on: false, at: '18:30', week: [1, 2, 3, 4] },
  { id: 'training', name: 'Time to train', about: 'On the days you choose, unless you already have', on: false, at: '17:30', week: [1, 3, 5] },
  { id: 'meds', name: 'Medicine', about: 'At the times you set. It can come late or not at all, so don’t rely on it alone', on: false },
  { id: 'cycle', name: 'Period expected', about: 'Worded so a locked screen gives nothing away', on: false, at: '09:00', days: '1' },
  { id: 'fertile', name: 'Fertile days start', about: 'Worded the same quiet way', on: false, at: '09:00', days: '0' },
  { id: 'cook', name: 'What’s for dinner', about: 'What you planned to eat that is still to come', on: false, at: '16:00' },
  { id: 'copy', name: 'Save a copy', about: 'First of each month, for your own safekeeping', on: false, at: '10:00' },
];
export const setup = saved => Object.fromEntries(KINDS.map(k => [k.id, { ...k, ...(saved?.[k.id] || {}) }]));

// what: { plansOn(date), meds(date), done(plan, date), steps: [{ title, date, done, loose, goal, goalName, ahead }], notes: [{ id, title, date, bell }], meals(date), muted: { goalId: true }, rated(date), studied(date), trained(date), checked(date), name }
export function schedule({ today, now, saved, what, days = 30 }) {
  const k = setup(saved), out = [];
  const at = (date, time, less = 0) => { const [y, m, d] = date.split('-').map(Number), [hh, mm] = time.split(':').map(Number); return new Date(y, m - 1, d, hh, mm - less).getTime(); };
  const add = (id, ms, title, body, view) => { if (ms > now) out.push({ id, at: new Date(ms).toISOString(), title: title.slice(0, 120), body: body.slice(0, 240), view }); };
  // One thing may ring several times. The last one before it starts can be ticked off from the notification, the earlier ones can't.
  const ring = (id, p, date, bells, view) => { const close = bells.filter(b => b[0] === 'm').sort((a, b) => a.slice(1) - b.slice(1))[0];
    for (const b of bells) { const n = Number(b.slice(1)), on = b[0] === 'm' ? date : addDays(date, -n); if (on < today || on >= addDays(today, days)) continue;
      const ms = b[0] === 'm' ? at(date, p.time, n) : at(on, b[0] === 'e' ? EVENING : k.ahead.at), gap = b[0] === 'm' ? 0 : n, day = fmt(date, { weekday: 'long', day: 'numeric', month: 'long' });
      const say = b[0] === 'm' ? (n ? `${p.time}, in ${n >= 60 ? `${n / 60} hour${n > 60 ? 's' : ''}` : `${n} minutes`}` : 'Starting now') : `${gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : `In ${gap} days, on ${day}`}${p.time ? `, ${p.time}` : ''}`;
      add(id === 'note' ? `note:${p.id}` : b === close && canTick(p) ? `plan:${p.id}:${date}` : `soon:${p.id}:${b}:${date}`, ms, p.title, say, view); } };
  for (let i = 0; i < days + FURTHEST; i++) { const date = addDays(today, i); for (const p of what.plansOn(date)) if (!p.quiet && !what.done(p, date)) { const mine = own(p); ring('plan', p, date, mine.length ? mine : usual(p, k), 'calendar'); } }
  for (const n of what.notes || []) if (n.date && n.bell && n.bell[0] !== 'm' && BELLS.some(([v]) => v === n.bell)) ring('note', n, n.date, [n.bell], 'notes');
  const steps = what.steps.filter(s => s.date && !s.done && !what.muted?.[s.goal]);
  for (let i = 0; i < days; i++) {
    const d = addDays(today, i), plans = what.plansOn(d).filter(p => !p.quiet && !what.done(p, d)), due = steps.filter(s => s.date === d);
    if (k.morning.on && plans.length + due.length) { const all = [...plans.map(p => (p.time ? `${p.time} ` : '') + p.title), ...due.map(s => s.title)]; add(`morning:${d}`, at(d, k.morning.at), all.length === 1 ? 'Good morning! One thing today' : `Good morning! ${all.length} things today`, all.length === 1 ? all[0] : all.slice(0, 4).map(x => '• ' + x).join('\n') + (all.length > 4 ? `\nand ${all.length - 4} more` : ''), 'calendar'); }
    if (k.steps.on) { const n = Number(k.steps.days); for (const s of steps) { const less = s.ahead ? Number(s.ahead) : n; if (s.date === addDays(d, less)) add(`step:${s.id}`, at(d, k.steps.at), s.title, `${s.goalName}: ${s.loose ? `aimed for ${fmt(s.date, { month: 'long' })}, which is nearly over` : less ? `due ${less === 1 ? 'tomorrow' : `in ${less} days`}` : 'due today'}`, 'goals'); } }
    if (k.checkin.on && weekday(d) === Number(k.checkin.day) && !what.checked(d)) add(`checkin:${d}`, at(d, k.checkin.at), `${what.name} has the kettle on`, 'Two minutes to look back at the week?', 'bao');
    if (k.rate.on && !what.rated(d)) add(`rate:${d}`, at(d, k.rate.at), 'How was today?', 'One tap gives the day its colour.', 'rate');
    if (k.study.on && k.study.week.includes(weekday(d)) && !what.studied(d)) add(`study:${d}`, at(d, k.study.at), 'Time to study', `${what.name} has found the glasses. Even ten minutes makes a bun.`, 'study');
    if (k.training.on && k.training.week.includes(weekday(d)) && !what.trained(d)) add(`training:${d}`, at(d, k.training.at), 'Time to train', 'Short and easy still counts.', 'training');
    if (k.meds.on) for (const time of [...new Set((what.meds?.(d) || []).map(m => m.time))]) add(`meds:${d}:${time}`, at(d, time), 'A small reminder', 'Something to tick off in Little Dumpling.', 'calendar'); // never says what, on a locked screen
    for (const [id, less] of [['cycle', Number(k.cycle.days)], ['fertile', Number(k.fertile.days)]]) if (k[id].on && what.cycle?.[id === 'cycle' ? 'period' : 'fertile'].includes(addDays(d, less))) add(`${id}:${d}`, at(d, k[id].at), what.cycle.say || 'A heads-up for the days ahead', 'Open to see.', 'cycle');
    if (k.cook.on) { const left = what.meals?.(d) || []; if (left.length) add(`cook:${d}`, at(d, k.cook.at), left.at(-1).title, left.length > 1 ? `Still to come today: ${left.map(m => m.title).join(', ')}` : 'Planned for today.', 'meals'); }
    if (k.copy.on && d.endsWith('-01')) add(`copy:${d}`, at(d, k.copy.at), 'Save a copy of Little Dumpling?', 'It’s in Settings, under Account.', 'settings');
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 200);
}
// The same notification without saying what it is about.
const VAGUE = { plan: 'Something you planned is coming up', soon: 'Something you planned is coming up', note: 'A note for you', cook: 'Something for today', morning: 'Your list for today is ready', step: 'A goal step is close', cycle: 'A heads-up for the days ahead', fertile: 'A heads-up for the days ahead' };
export const discreet = n => { const say = VAGUE[n.id.split(':')[0]]; return say ? { ...n, title: 'Little Dumpling', body: say } : n; };
// How much is left on each of the coming days, for the number on the app icon: things to tick off and goal steps due. Only numbers, no names.
export const leftOn = (from, what, days = 14) => Object.fromEntries(Array.from({ length: days }, (_, i) => addDays(from, i)).map(d => [d, what.plans(d).filter(p => !what.done(p, d)).length + what.steps.filter(s => s.date === d && !s.done).length]));
