// What Bao makes of your day: from the names of today's events to something to wear and something to say. Word lists only, nothing is guessed.
import { P, L, HOLD, GLASSES } from './bao-art.js';

const HAT = { where: 'head', art: [P('M50 -8 64 27Q50 32 36 27z', '#d9607a'), P('M45.500 3.500 41 15 60 9 56 0zM38.500 21 36 27Q50 32 64 27L62 21Q50 26 38.500 21z', '#f2c96b'), ['circle', { cx: 50, cy: -8, r: 4.5, fill: '#fff3df' }]] };
const STRAW = { where: 'head', art: [['ellipse', { cx: 50, cy: 29, rx: 30, ry: 6.5, fill: '#e2bd77' }], P('M35 28c0-14 6-19 15-19s15 5 15 19q-15 5-30 0z', '#efd193'), P('M35 23.500q15 5 30 0v4.500q-15 5-30 0z', '#c0604c')] };
const BOW = { where: 'body', art: [P('M50 80 36 72v16zM50 80l14-8v16z', '#8f3f55'), ['circle', { cx: 50, cy: 80, r: 4, fill: '#692a3c' }]] };
const PLASTER = { where: 'face', art: [['rect', { x: 62, y: 42, width: 17, height: 7, rx: 3.5, fill: '#dda27c', transform: 'rotate(38 70 45)' }], ['rect', { x: 68, y: 43.5, width: 5, height: 4, rx: 1, fill: '#f3d3b8', transform: 'rotate(38 70 45)' }]] };
const BAND = { where: 'head', art: [P('M25 41Q50 30 75 41l1.500 5.500Q50 35 23.500 46.500z', '#c9584a'), L('M28 42Q50 33 72 42', '#fff3df', 1.6)] };
const PHONES = { where: 'head', art: [L('M20 56C18 22 82 22 80 56', '#4b403c', 4.5), ['rect', { x: 13, y: 52, width: 11, height: 17, rx: 5, fill: '#b5586a' }], ['rect', { x: 76, y: 52, width: 11, height: 17, rx: 5, fill: '#b5586a' }]] };
const SANTA = { where: 'head', art: [P('M33 27C36 8 48 0 70 10q5 4 4 12-7-6-12-4l4 9z', '#c34a42'), ['circle', { cx: 74, cy: 23, r: 4.5, fill: '#fff' }], ['rect', { x: 30, y: 24, width: 40, height: 7.5, rx: 3.7, fill: '#fff' }]] };

// First match wins, so the big days come first. {x} is the name of the event.
const KINDS = [
  { id: 'birthday', re: /\b(birthday|bday|b-day)\b/i, wear: HAT, mood: 'party', say: ['“{x}” today! I’ve had this hat on since dawn.', 'Cake counts as a meal on “{x}”. I checked.'], soft: '“{x}” is today. A good day for a kind word.' },
  { id: 'wedding', re: /\b(wedding|gala|prom|graduation|ceremony|anniversary)\b/i, wear: BOW, mood: 'love', say: ['“{x}”, and I own a bow tie. Finally.', 'I ironed myself for “{x}”.'], soft: '“{x}” is today. You’ll look lovely.' },
  { id: 'trip', re: /\b(trip|holiday|vacation|flight|fly|airport|travel|getaway|camping|beach)\b/i, wear: STRAW, hold: 'goals', mood: 'happy', say: ['Bag packed for “{x}”. It’s mostly snacks.', '“{x}”! I fit in hand luggage, just so you know.'], soft: '“{x}” is today. Keys, charger, something nice to eat.' },
  { id: 'exam', re: /\b(exam|test|interview|presentation|thesis|quiz|assessment)\b/i, wear: GLASSES, mood: 'happy', say: ['Glasses on for “{x}”. We know things.', '“{x}” today. Breathe out slowly, then show them.'], soft: '“{x}” is today. You’ve prepared. Breathe out slowly.' },
  { id: 'doctor', re: /\b(dentist|doctor|hospital|gp|vaccine|vaccination|surgery|check-?up|physio)\b/i, wear: PLASTER, mood: 'wait', say: ['I put a plaster on too, for “{x}”. Solidarity.', '“{x}” today. I’ll be brave if you are.'], soft: '“{x}” is today. It’ll be over before you know it.' },
  { id: 'race', re: /\b(race|marathon|match|tournament|hike|gym|run|10k|5k|parkrun)\b/i, wear: BAND, mood: 'happy', say: ['Headband on. “{x}” won’t know what hit it.', 'I stretched for “{x}”. I’m dough, it’s easy.'], soft: '“{x}” is today. Go at your own pace.' },
  { id: 'music', re: /\b(concert|gig|festival|party|karaoke|dj)\b/i, wear: PHONES, mood: 'party', say: ['“{x}” later! I’ve been rehearsing my wobble.', 'Warming up for “{x}”.'], soft: '“{x}” is today. Enjoy every bit of it.' },
  { id: 'christmas', re: /\b(christmas|xmas|secret santa)\b/i, wear: SANTA, mood: 'party', say: ['Ho ho dough. “{x}” is today!'], soft: '“{x}” is today. Warm wishes from the steamer.' },
];
const fill = (t, x) => t.replace('{x}', x.length > 40 ? x.slice(0, 39) + '…' : x);
// today: the titles of what's on. ahead: [{ title, days }] you're counting down to. manner: silly, gentle or brief.
export function occasion(today, ahead = [], manner = 'silly') {
  for (const k of KINDS) { const x = today.find(t => k.re.test(t)); if (x) return { id: k.id, wear: k.wear, hold: k.hold && HOLD[k.hold] ? k.hold : '', mood: k.mood, lines: (manner === 'silly' ? k.say : [k.soft]).map(t => fill(t, x)) }; }
  const near = ahead.find(a => a.days > 0 && a.days <= 3); if (!near) return null;
  const n = near.days === 1 ? 'One more sleep' : `${near.days} more sleeps`; return { id: 'soon', wear: null, hold: '', mood: 'party', lines: [fill(manner === 'silly' ? `${n} until “{x}”. I can’t sit still.` : `${n} until “{x}”.`, near.title)] };
}
