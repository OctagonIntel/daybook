// Sums for sleep. A day holds the night before it: bed is when you fell asleep, up is when you woke, both 'HH:MM'.
const mins = t => (/^\d\d:\d\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
export function slept(day) {
  const a = mins(day?.bed), b = mins(day?.up);
  if (a === null || b === null) return null;
  return ((b - a + 1440) % 1440) || null;
}
export const hours = n => { const m = Math.round(n), h = Math.floor(m / 60); return [h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' '); };
// Your usual times: the middle of the last seven nights you noted, to the nearest five minutes.
export function usualTimes(days, before) {
  const list = days.filter(d => d.date < before && slept(d)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  if (!list.length) return { bed: '23:00', up: '07:00' };
  // Counted from noon, so half past eleven and half past midnight sit next to each other.
  const mid = (k, from) => { const l = list.map(d => (mins(d[k]) - from + 1440) % 1440).sort((a, b) => a - b), m = (Math.round(l[l.length >> 1] / 5) * 5 + from) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  return { bed: mid('bed', 720), up: mid('up', 0) };
}
