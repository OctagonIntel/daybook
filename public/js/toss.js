// Throwing Bao, as plain calculations so it can be tested, and what he says about it.
const G = 0.0032, FASTEST = 2.6, CAREFUL = 0.8;
// How fast he was going when you let go, in pixels per ms. Nothing if you were just putting him down.
export function thrown(trail, now) {
  const late = trail.filter(p => now - p.t < 110); if (late.length < 2) return null;
  const a = late[0], b = late.at(-1), ms = b.t - a.t; if (ms < 8) return null;
  const x = (b.x - a.x) / ms, y = (b.y - a.y) / ms, speed = Math.hypot(x, y); if (speed < CAREFUL) return null;
  const k = Math.min(1, FASTEST / speed); return { x: x * k, y: y * k };
}
// Where he goes, one point every 16 ms, until he lands. lands(x, from, to) gives the edge he meets on the way down, if any.
export function flight(at, v, { left, right, top, floor, lands }) {
  let { x, y } = at, vx = v.x, vy = v.y; const path = [{ x, y }]; path.on = null;
  for (let i = 0; i < 400; i++) {
    const before = y; vy += G * 16; x += vx * 16; y += vy * 16;
    if (x < left) { x = left; vx = Math.abs(vx) * 0.6; } else if (x > right) { x = right; vx = -Math.abs(vx) * 0.6; }
    if (y < top && vy < 0) { y = top; vy = Math.abs(vy) * 0.3; }
    if (vy > 0) { const on = y > before && lands(x, before, y); if (on) { path.on = on; return path; } if (y >= floor) { path.push({ x, y: floor }); return path; } }
    path.push({ x, y });
  }
  path.push({ x, y: floor }); return path;
}
export const TICKLED = ['Hee hee! Stop! Don’t stop.', 'Not the pleats!', 'I’m going to spill!', 'Hahaha, that’s my ticklish side. They’re all my ticklish side.', 'Mercy! I’m only dough!'];
export const TOSSED = ['Wheee!', 'Again! Again!', 'I saw my house from up there.', 'Ten out of ten landing. I checked.', 'I left my filling up there.', 'Is this what birds do all day?'];
export const EATEN = {
  any: ['Nom. Still warm.', 'You made this by studying? It tastes clever.', 'For me? I’ll act surprised.', 'Delicious. I have no further questions.'],
  gold: 'A golden one? I’ll chew slowly. This took you fifty hours.', dawn: 'Tastes like sunrise. And a little like yawning.', moon: 'A midnight snack, at last.', comeback: 'This one tastes like you came back.', long: 'Slow-steamed. I can taste the patience.', weekend: 'Mmm. Saturday flavour.',
};

// Being swung about. Every sharp turn at speed adds up and wears off again. Gives back 0 (fine), 1 (frightened) or 2 (dizzy).
export function swing(s, x, y, t) {
  if (s.t === undefined) { Object.assign(s, { x, y, t, way: null, turned: 0 }); return 0; }
  const dx = x - s.x, dy = y - s.y, ms = Math.max(1, t - s.t), far = Math.hypot(dx, dy); if (far < 10 && ms < 250) return grade(s);
  s.turned *= 0.5 ** (ms / 1400); const speed = far / ms, way = Math.atan2(dy, dx);
  if (speed > 0.6) { if (s.way !== null) { const a = Math.abs(way - s.way) % (2 * Math.PI); s.turned += Math.min(a, 2 * Math.PI - a); } s.way = way; } else if (ms > 300) s.way = null;
  Object.assign(s, { x, y, t, speed }); return grade(s);
}
const grade = s => (s.turned > 15 ? 2 : s.turned > 5 || s.speed > 2.2 ? 1 : 0);
export const DIZZY = ['I need a minute. And a bucket.', 'Which one of you is the calendar?', 'My filling has moved.', 'Please tell the room to sit down.', 'I’m fine. All three of me.'];
export const BETTER = 'That settled my stomach. Thank you.';
