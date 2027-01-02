// How Bao is drawn: shapes only, as [tag, attributes, children], so the app and the notification pictures share one dumpling.
// Drawn in a 100 x 100 box; the head's top is near y = 30.
export const P = (d, fill, more) => ['path', { d, fill, ...more }];
export const L = (d, stroke = '#3a2822', w = 2.5) => ['path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
const G = (attrs, ...kids) => ['g', attrs, kids.filter(Boolean)];
const O = (cx, cy, rx, ry, fill, more) => ['ellipse', { cx, cy, rx, ry, fill, ...more }];
const INK = '#3a2822', EDGE = '#c39a6e';
// What he's made of: [name, dough, edge, folds, feet].
export const DOUGHS = { plain: ['Plain flour', '#fdf1dc', EDGE, '#dcb587', '#f0d3a9'], golden: ['Pan-fried', '#f6d79b', '#b07f3c', '#d19f55', '#e2b66c'], matcha: ['Matcha', '#dfe9c2', '#85975a', '#adbf82', '#c4d3a0'], berry: ['Strawberry', '#fbd9d3', '#c27f7b', '#e3a9a3', '#efbdb6'], taro: ['Taro', '#e7d8ec', '#94799f', '#bda3c7', '#d2bedb'], sesame: ['Black sesame', '#cfc8c1', '#6f655e', '#9a9089', '#b3aaa2'] };
export const CHEEKS = { rosy: 'Rosy', freckles: 'Freckles', none: 'Bare' };

// Something to carry, by page.
export const HOLD = {
  goals: [L('M87 64v-3.500q0-1.500 1.500-1.500h5q1.500 0 1.500 1.500V64', '#6b452e', 2), ['rect', { x: 79, y: 64, width: 23, height: 18, rx: 3.5, fill: '#b57a52', stroke: '#6b452e', 'stroke-width': 1.3 }], P('M79.700 71h21.600v2.600H79.700z', '#8d5a3a'), ['rect', { x: 88.5, y: 69.8, width: 4, height: 5, rx: 1, fill: '#ecd7a2' }]],
  insights: [L('M83.500 66.500l-7 8.500', '#8d5a3a', 4.2), ['circle', { cx: 89, cy: 59, r: 9.2, fill: '#eef3ee', 'fill-opacity': 0.55, stroke: '#8d5a3a', 'stroke-width': 2.8 }], L('M84.500 57.500q1-3.500 4.500-4', '#fff', 1.8)],
  training: [L('M80 71h20', '#8b837d', 3), ['rect', { x: 77, y: 63, width: 6, height: 16, rx: 2.5, fill: '#59514d' }], ['rect', { x: 97, y: 63, width: 6, height: 16, rx: 2.5, fill: '#59514d' }], L('M79 66v6M99 66v6', '#8b837d', 1.3)],
  shopping: [L('M85 62c-2-3 2-5 0-8M92 62c-2-3 2-5 0-8', '#c5bbb2', 1.8), P('M76 66h25c0 10-5 15-12.500 15S76 76 76 66z', '#b5646a', { stroke: '#7c3f45', 'stroke-width': 1.3 }), L('M79 70.500q9.500 2.500 19 0', '#e9c9b4', 1.6)],
  meals: [L('M82 54v28', '#a8794f', 3.2), O(82, 47, 5.5, 7.5, '#bd8c5f', { stroke: '#7d5536', 'stroke-width': 1.2 }), O(81.3, 46, 2.6, 4.2, '#a8794f')],
  study: [P('M76 65c5-3 9-2 12.500 1 3.500-3 7.500-4 12.500-1v16c-5-2.500-9-1.500-12.500 1-3.500-2.500-7.500-3.500-12.500-1z', '#fff8ea', { stroke: '#8d5a3a', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }), L('M88.500 66v15.500', '#8d5a3a', 1.2), L('M79.500 69q3-1 6 .5M79.500 73q3-1 6 .5M91.500 69.500q3-1.500 6-.5M91.500 73.500q3-1.500 6-.5', '#cdb393', 1)],
  calendar: [P('M81 76l12.500-21 6 3.600L87 79.600z', '#dfb15e', { stroke: '#8d5a3a', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }), P('M93.500 55l1.800-3q3.200-1 5 1.800l-.8 4.800z', '#cf7f76'), P('M81 76l-1.200 7.500L87 79.600z', '#f5e4c6')],
};
// Glasses for studying, used by the study page and its notification.
export const GLASSES = { where: 'face', art: [...[38.5, 61.5].map(cx => ['circle', { cx, cy: 54, r: 8.2, fill: '#fff', 'fill-opacity': 0.28, stroke: '#6b452e', 'stroke-width': 2 }]), L('M46.700 53q3.300-2 6.600 0', '#6b452e', 2)] };

const eye = (cx, up = 0) => [O(cx, 54, 4.1, 5, INK), ['circle', { cx: cx - 1.3, cy: 52 - up, r: 1.7, fill: '#fff' }], ['circle', { cx: cx + 1.5, cy: 56 - up, r: 0.8, fill: '#fff', opacity: 0.85 }]];
const heart = cx => P(`M${cx} 59.500c-5-3.600-6.300-6-5.500-8.300.9-2.500 4.200-2.600 5.500 0 1.300-2.600 4.600-2.500 5.500 0 .8 2.300-.5 4.700-5.500 8.300z`, '#d9606a');
// More faces. Dizzy, frightened, busy, proud, sad, startled, and hands over the eyes for passwords.
const swirl = cx => L(`M${cx} 54a1.300 1.300 0 0 1 2.600 0a2.600 2.600 0 0 1-5.200 0a3.900 3.900 0 0 1 7.800 0a5 5 0 0 1-8.400 3.900`, INK, 1.5);
const wide = (cx, pupil) => [O(cx, 53.5, 5.6, 6.6, '#fff', { stroke: INK, 'stroke-width': 1.5 }), O(cx, 54, pupil, pupil, INK)];
const busy = cx => [O(cx, 55.5, 4, 4.2, INK), ['circle', { cx: cx - 1, cy: 57, r: 1.3, fill: '#fff' }], L(`M${cx - 5} 51.800q5-1.600 10 0`, INK, 2)];
const star = cx => P(`M${cx} 47.500l1.900 4.100 4.500.5-3.300 3.100.9 4.400-4-2.200-4 2.200.9-4.400-3.300-3.100 4.500-.5z`, '#e2a63a', { stroke: '#8d5a1f', 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
const paws = ['M13 71C15 58 25 48.500 38 46.500c7-.8 10.500 3.500 9.500 8-1 4.300-5 6-10 6.500-7 1-12 5-16 12z', 'M87 71C85 58 75 48.500 62 46.500c-7-.8-10.500 3.500-9.500 8 1 4.300 5 6 10 6.500 7 1 12 5 16 12z'].map(d => P(d, 'DOUGH', { stroke: 'EDGE', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
const EYES = {
  sick: [swirl(38.5), swirl(61.5)], scared: [...wide(38.5, 1.7), ...wide(61.5, 1.7)], shock: [...wide(38.5, 2.9), ...wide(61.5, 2.9)], focus: [...busy(38.5), ...busy(61.5)], proud: [star(38.5), star(61.5)], sad: [...eye(38.5, 0.6), ...eye(61.5, 0.6)], shy: [...paws, L('M40.500 50.500l6 1M40 55l6.500.3M59.500 50.500l-6 1M60 55l-6.500.3', 'EDGE', 1.2)],
  happy: [...eye(38.5), ...eye(61.5)], wait: [...eye(38.5, 0.6), ...eye(61.5, 0.6)],
  party: [L('M33.800 56q4.700-6.500 9.400 0M56.800 56q4.700-6.500 9.400 0', INK, 2.6)], nap: [L('M33.800 53.500q4.700 5 9.400 0M56.800 53.500q4.700 5 9.400 0', INK, 2.4)], love: [heart(38.5), heart(61.5)],
};
const smile = L('M45.200 61.200q2.300 3.600 4.800.5 2.500 3.100 4.800-.5', INK, 2), open = [P('M43.300 60q6.700 1.800 13.400 0c.4 6-2.600 9.800-6.700 9.800s-7.100-3.800-6.700-9.800z', '#7b3036', { stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }), P('M45.800 67.200q4.200-3.600 8.400 0-1.700 2.200-4.200 2.200t-4.200-2.200z', '#e98f8a')];
const wobble = L('M43 64q1.750-3 3.500 0t3.500 0 3.500 0 3.500 0', INK, 1.9);
const MOUTH = {
  sick: [wobble], scared: [wobble], shock: [O(50, 64.5, 3.2, 4.2, '#7b3036', { stroke: INK, 'stroke-width': 1.1 })], focus: [L('M46 62.500h8', INK, 2), P('M50.500 62.800h4.200v2.400a2.100 2.100 0 0 1-4.200 0z', '#e98f8a', { stroke: INK, 'stroke-width': 0.9 })], proud: open, sad: [L('M45.500 65q4.500-4.400 9 0', INK, 2)], shy: [L('M47.500 65q2.500 2.200 5 0', INK, 2)], happy: [smile], love: [smile], party: open, wait: [L('M46.500 63.800q3.500-3 7 0', INK, 2)], nap: [O(50, 63, 2, 2.5, '#7b3036')] };
const spark = (x, y, r) => P(`M${x} ${y - r}q${r * 0.2} ${r * 0.8} ${r} ${r}-${r * 0.8} ${r * 0.2}-${r} ${r}-${r * 0.2}-${r * 0.8}-${r}-${r} ${r * 0.8}-${r * 0.2} ${r}-${r}z`, '#e6b65c');
export const BODY = 'M50 30.500c7 0 12 2.200 18 5.500 13.500 7.500 21.500 19.500 21.500 33 0 17-15 24-39.500 24S10.500 86 10.500 69C10.500 55.500 18.500 43.500 32 36c6-3.300 11-5.500 18-5.500z';
export const KNOT = 'M42.300 32.200C41.300 26 45.500 22 50.300 22s8.700 4 7.400 10.200c-4 2.600-11.400 2.600-15.400 0z';
const ARMS = {
  low: ['M14 64c-6 2-9.500 8-7.200 11.500 2.700 3.500 8 .8 10.200-4.500z', 'M86 64c6 2 9.500 8 7.200 11.500-2.700 3.500-8 .8-10.200-4.500z'],
  up: ['M16.500 58C9.500 55.500 4.500 49 7 45c2.800-3.700 10 .8 14 7.500z', 'M83.500 58c7-2.500 12-9 9.500-13-2.800-3.700-10 .8-14 7.500z'],
};

export const MOODS = Object.keys(EYES);
const dressed = (list, dough, edge) => list.map(([tag, a, kids]) => [tag, { ...a, ...(a.fill === 'DOUGH' && { fill: dough }), ...(a.stroke === 'EDGE' && { stroke: edge }) }, kids]);
// mood: one of MOODS. worn: [{ where, kids }].  Flat colours only: Bao is a 2D dumpling.
export function baoArt({ mood = 'happy', hold = '', worn = [], shadow = true, made = 'plain', cheeks = 'rosy' } = {}) {
  const [, dough, EDGE, FOLD, feet] = DOUGHS[made] || DOUGHS.plain;
  const at = k => worn.filter(w => (w.where || 'head') === k).slice(-1).flatMap(w => w.kids), arms = ARMS[['party', 'scared', 'shock', 'proud'].includes(mood) ? 'up' : 'low'], arm = d => P(d, dough, { stroke: EDGE, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
  return [
    shadow && O(50, 96.500, 31, 3.400, '#2b1a10', { opacity: 0.16 }),
    G({ class: 'legs' }, ...[38.5, 61.5].map(x => O(x, 92.500, 7.2, 4.2, feet, { stroke: EDGE, 'stroke-width': 1.5 }))),
    G({ class: 'body' },
      mood !== 'shy' && G({ class: 'arm left' }, arm(arms[0])), mood !== 'shy' && !HOLD[hold] && G({ class: 'arm right' }, arm(arms[1])),
      P(BODY, dough, { stroke: EDGE, 'stroke-width': 1.6 }), mood === 'sick' && P(BODY, '#8fb04f', { opacity: 0.3 }),
      // folds running down from the knot
      L('M44.500 33.500Q40.500 39.500 31.500 42.500M47.800 34.500Q46.500 40.500 41 45M55.500 33.500Q59.500 39.500 68.500 42.500M52.200 34.500Q53.500 40.500 59 45', FOLD, 2),
      P(KNOT, dough, { stroke: EDGE, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }), L('M46 29.800c-.3-4 6.800-5.600 7.800-2 .7 2.800-3.400 3.600-4 1.500', FOLD, 1.7),
      ...(cheeks === 'none' ? [] : cheeks === 'freckles' ? [25.5, 29, 32, 68, 71, 74.5].map((x, i) => O(x, 63 + (i % 3 === 1 ? 2.6 : 0), 1.1, 1.1, EDGE)) : [O(28, 64, 5.4, 3.8, mood === 'sick' ? '#a9c27a' : '#f4b0a4'), O(72, 64, 5.4, 3.8, mood === 'sick' ? '#a9c27a' : '#f4b0a4')]),
      ['wait', 'scared', 'sad'].includes(mood) && L('M33.500 46.300q2.600-2.600 6-2.800M66.500 46.300q-2.600-2.600-6-2.800', INK, 1.9),
      G({ class: 'eyes' }, ...dressed(EYES[mood] || EYES.happy, dough, EDGE)), G({ class: 'mouth' }, ...(MOUTH[mood] || MOUTH.happy)),
      HOLD[hold] && G({ class: 'hold' }, ...HOLD[hold], O(79.5, 74, 5, 4.6, dough, { stroke: EDGE, 'stroke-width': 1.4 })),
      ...at('body'), ...at('face'), ...at('head')),
    mood === 'scared' && P('M77 38q4.500 6.500 0 8.500-4.500-2 0-8.500z', '#d5e3da', { stroke: '#93aaa0', 'stroke-width': 1 }), mood === 'sad' && P('M33 60q3.600 5.500 0 7.200-3.600-1.700 0-7.200z', '#d5e3da', { stroke: '#93aaa0', 'stroke-width': 1 }),
    ['party', 'proud'].includes(mood) && G({ class: 'sparks' }, spark(8, 28, 5), spark(91, 22, 6), spark(97, 38, 3)),
    mood === 'nap' && G({ class: 'zz' }, L('M78 30h6l-6 7h6', 'currentColor', 1.9), L('M88 17h7.500l-7.500 9h7.500', 'currentColor', 2.2)),
  ].filter(Boolean);
}
export const asText = list => list.filter(Boolean).map(([tag, attrs, kids]) => `<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${kids ? asText(kids) : ''}</${tag}>`).join('');
