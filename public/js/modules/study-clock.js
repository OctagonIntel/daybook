// The study clock and the bun shelf, as plain calculations so they can be tested.
// A session: { ran: ms counted, since: when the clock last started or 0, left: when you went away or 0, gap: ms away and not yet decided, slips, ... }
const GRACE = 10000; // glancing away this briefly still counts

export const fresh = (now, more) => ({ ran: 0, since: now, left: 0, gap: 0, slips: 0, begun: now, beat: now, ...more });
export const counted = (s, now) => s.ran + (s.since ? Math.max(0, now - s.since) : 0);
export const leave = (s, now) => (s.since ? { ...s, ran: s.ran + Math.max(0, now - s.since), since: 0, left: now } : s);
export function back(s, now) {
  if (!s.left) return s;
  const gone = Math.max(0, now - s.left);
  return gone <= GRACE ? { ...s, ran: s.ran + gone, since: now, left: 0 } : { ...s, since: now, left: 0, gap: s.gap + gone };
}
// Was the time away study after all?
export const decide = (s, yes) => ({ ...s, ran: s.ran + (yes ? s.gap : 0), slips: s.slips + (yes ? 0 : 1), gap: 0 });
export const pause = (s, now) => ({ ...s, ran: counted(s, now), since: 0, left: 0, paused: true });
export const resume = (s, now) => ({ ...s, since: now, paused: false });
// The app was closed or crashed while the clock ran: it only saw you up to its last heartbeat.
export const wake = s => (s.since ? leave(s, Math.max(s.beat, s.since)) : s);

export const length = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

// ---------- buns ----------
// Rules see the session, the sessions before it, and days between dates.
const total = l => l.reduce((t, s) => t + s.minutes, 0);
const crosses = (s, past, n) => total(past) < n && total(past) + s.minutes >= n;
export const BUNS = [
  { id: 'gold', name: 'Golden bun', hint: '50 hours of study in all', dough: '#f2c14e', top: '#fff3cf', rule: (s, past) => crosses(s, past, 3000) },
  { id: 'ten', name: 'Ten-hour bun', hint: '10 hours of study in all', dough: '#e59b6d', top: '#8a4b2a', rule: (s, past) => crosses(s, past, 600) },
  { id: 'five', name: 'Steady bun', hint: 'Study on five days within a week', dough: '#a8cf9a', top: '#3f7d4e', rule: (s, past, gap) => new Set([...past.filter(p => gap(p.date, s.date) < 7), s].map(p => p.date)).size >= 5 },
  { id: 'comeback', name: 'Comeback bun', hint: 'Return after five or more days away', dough: '#f4b7c3', top: '#b8456b', rule: (s, past, gap) => past.length > 0 && gap(past.at(-1).date, s.date) >= 5 },
  { id: 'long', name: 'Slow-steamed bun', hint: 'One session of 50 minutes or more', dough: '#c9a98a', top: '#5b3a29', rule: s => s.minutes >= 50 },
  { id: 'still', name: 'Unbroken bun', hint: '25 minutes without wandering off', dough: '#fff6e0', top: '#c2382e', rule: s => s.minutes >= 25 && !s.slips },
  { id: 'dawn', name: 'Sunrise bun', hint: 'Start before 8 in the morning', dough: '#ffd0a1', top: '#f0743e', rule: s => s.hour < 8 && s.hour >= 4 },
  { id: 'moon', name: 'Midnight bun', hint: 'Start after 10 at night', dough: '#8f84b5', top: '#f6e3c4', rule: s => s.hour >= 22 || s.hour < 4 },
  { id: 'batch', name: 'Second batch', hint: 'Two sessions in one day', dough: '#e8d3a7', top: '#a9683b', rule: (s, past) => past.some(p => p.date === s.date) },
  { id: 'weekend', name: 'Weekend bun', hint: 'Study on a Saturday or Sunday', dough: '#bfe0d2', top: '#2f8f83', rule: s => [0, 6].includes(new Date(s.date + 'T00:00:00Z').getUTCDay()) },
  { id: 'plain', name: 'Plain bun', hint: 'Any session of 10 minutes or more', dough: '#fbf1de', top: '#dfc9a8', rule: () => true },
];
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// One bun per session of ten minutes or more. Of the kinds a session fits, you get the one you have fewest of, rarest first.
export function bake(sessions) {
  const past = [], have = new Map(), out = [];
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || (a.begun || 0) - (b.begun || 0))) {
    if (s.minutes >= 10) {
      const fits = BUNS.filter(b => b.rule(s, past, days)), pick = fits.reduce((a, b) => ((have.get(b.id) || 0) < (have.get(a.id) || 0) ? b : a));
      have.set(pick.id, (have.get(pick.id) || 0) + 1);
      out.push({ session: s.id, bun: pick, first: have.get(pick.id) === 1 });
    }
    past.push(s);
  }
  return out;
}
