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
