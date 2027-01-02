// Bao's tricks: what he can do, how much play each takes, and the moves themselves.
// The pictures he juggles come from outside, so the counting can be tested on its own.
export const TRICKS = [
  { id: 'dance', name: 'Dumpling dance', at: 3, say: 'I call this one “the simmer”.' },
  { id: 'flip', name: 'Backflip', at: 8, say: 'Ta-da! Nothing fell out.' },
  { id: 'catch', name: 'Catch', at: 16, say: 'Caught it. With my face, but still.' },
  { id: 'balance', name: 'Bun on the head', at: 28, say: 'Nobody breathe.' },
  { id: 'glide', name: 'Moonwalk', at: 45, say: 'I’m walking forwards. I think.' },
  { id: 'double', name: 'Double somersault', at: 70, say: 'I saw tomorrow up there. It looks fine.' },
  { id: 'juggle', name: 'Juggling', at: 100, say: 'Three buns, no hands. Well, small hands.' },
];
// Throwing and tickling count once, a bun counts three times. Nothing ever goes down again.
export const played = (play, treats) => (Number(play?.n) || 0) + 3 * Object.entries(treats || {}).reduce((t, [k, v]) => t + (k !== 'id' && typeof v === 'number' && v > 0 ? v : 0), 0);
export const learned = n => TRICKS.filter(t => n >= t.at);
export const upNext = n => TRICKS.find(t => n < t.at) || null;

const arc = (from, to, height, turn, steps = 14) => Array.from({ length: steps + 1 }, (_, i) => { const k = i / steps; return { transform: `translate(${from + (to - from) * k}%, ${-height * 4 * k * (1 - k)}%) rotate(${turn * k}deg)` }; });
const crouch = { transform: 'translate(0, 6%) scale(1.1, .86)' }, land = [{ transform: 'translate(0, 5%) scale(1.12, .84)' }, { transform: 'none' }];
const MOVES = {
  dance: [[...Array.from({ length: 12 }, (_, i) => ({ transform: `translate(${i % 2 ? 9 : -9}%, ${i % 2 ? -5 : 0}%) rotate(${i % 2 ? 11 : -11}deg)` })), { transform: 'none' }], 2200],
  flip: [[{ transform: 'none' }, crouch, ...arc(0, 0, 75, -360), ...land], 1100],
  catch: [[{ transform: 'none' }, { transform: 'none' }, crouch, ...arc(0, 0, 45, 0, 8), ...land], 1150],
  balance: [[{ transform: 'none' }, { transform: 'scale(1.06, .92)' }, ...[-5, 5, -4, 4, -2].map(a => ({ transform: `rotate(${a}deg)` })), { transform: 'scale(1.06, .92)' }, { transform: 'none' }], 2800],
  glide: [[{ transform: 'none' }, ...Array.from({ length: 8 }, (_, i) => ({ transform: `translate(${-(i + 1) * 7}%, 0) rotate(${i % 2 ? 4 : -2}deg)` })), ...Array.from({ length: 8 }, (_, i) => ({ transform: `translate(${-56 + (i + 1) * 7}%, 0) rotate(${i % 2 ? -4 : 2}deg)` }))], 2800],
  double: [[{ transform: 'none' }, crouch, ...arc(0, 0, 80, 720, 20), ...land], 1400],
  juggle: [[{ transform: 'none' }, ...Array.from({ length: 12 }, (_, i) => ({ transform: `rotate(${i % 2 ? 3 : -3}deg) translate(0, ${i % 2 ? -2 : 0}%)` })), { transform: 'none' }], 3000],
};
// Where the buns go, in percent of their own size.
const ring = phase => Array.from({ length: 25 }, (_, i) => { const a = ((i / 12) + phase) * 2 * Math.PI; return { transform: `translate(${Math.cos(a) * 120}%, ${Math.sin(a) * 75 - 70}%) rotate(${i * 30}deg)`, opacity: i < 1 || i > 23 ? 0 : 1 }; });
const PROPS = {
  catch: [[{ transform: 'translate(0, -330%)', opacity: 0 }, { transform: 'translate(0, -240%)', opacity: 1, offset: 0.15 }, { transform: 'translate(0, 5%) scale(.8)', opacity: 1, offset: 0.52 }, { transform: 'translate(0, 30%) scale(.2)', opacity: 0, offset: 0.6 }, { transform: 'translate(0, 30%) scale(.2)', opacity: 0 }]],
  balance: [[{ transform: 'translate(0, -260%)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.12 }, ...[-9, 9, -7, 7, -4].map((a, i) => ({ transform: `translate(${a}%, 0) rotate(${a}deg)`, opacity: 1, offset: 0.25 + i * 0.13 })), { transform: 'none', opacity: 1, offset: 0.88 }, { transform: 'translate(0, -120%)', opacity: 0 }]],
  juggle: [ring(0), ring(1 / 3), ring(2 / 3)],
};
// box: what he's in; figure: his picture. bun: () => a picture of a bun. Gives back when it's over.
export function perform(box, id, bun) {
  const figure = box.querySelector('.bao'), [frames, duration] = MOVES[id]; if (!figure) return Promise.resolve();
  box.querySelectorAll('.prop').forEach(p => p.remove()); figure.getAnimations().filter(a => a.id === 'trick').forEach(a => a.cancel());
  for (const f of PROPS[id] || []) { const p = bun(); p.classList.add('prop'); box.append(p); const run = p.animate(f, { duration, fill: 'both' }); run.onfinish = run.oncancel = () => p.remove(); }
  const run = figure.animate(frames, { duration, easing: 'linear', id: 'trick' }); figure.style.transformOrigin = '50% 60%';
  return run.finished.catch(() => {});
}
