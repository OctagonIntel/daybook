// The colours an event, a folder or a calendar can have. style.css has the shades.
export const TINTS = [['', 'No colour'], ['1', 'Persimmon'], ['2', 'Moss'], ['3', 'Plum'], ['4', 'Honey'], ['5', 'Teal'], ['6', 'Rose'], ['7', 'Cinnamon'], ['8', 'Ash']];
// What things can be about. These are only the first ones: you can rename, recolour, add and remove them in Settings.
export const TOPICS = [['work', 'Work', '4'], ['study', 'Study', '3'], ['health', 'Health', '2'], ['travel', 'Travel', '5'], ['people', 'Friends and family', '6'], ['creative', 'Creative', '1'], ['money', 'Money', '7'], ['home', 'Home', '8']].map(([id, name, tint]) => ({ id, name, tint }));
export const MOST_TOPICS = 12;
// The topic a kind of goal has until you pick another.
const OF_KIND = { travel: 'travel', move: 'travel', education: 'study', career: 'work', money: 'money', health: 'health', creative: 'creative' };
const KNOWN = new Set(TINTS.map(t => t[0]));
// A list as it was saved, without anything that doesn't belong in one. Nothing saved yet means the first ones.
export const tidyTopics = list => (Array.isArray(list) ? list.filter(t => t && typeof t.id === 'string' && typeof t.name === 'string' && t.name.trim()).slice(0, MOST_TOPICS).map(t => ({ id: t.id, name: t.name.trim().slice(0, 30), tint: KNOWN.has(t.tint) ? t.tint : '' })) : TOPICS);
const find = (list, id) => (id && list.find(t => t.id === id)) || null;
// 'none' means: no topic, whatever its kind or goal says.
export const goalTopic = (list, goal) => (!goal || goal.topic === 'none' ? null : find(list, goal.topic) || find(list, OF_KIND[goal.area]));
export const eventTopic = (list, p, goal) => (p.topic === 'none' ? null : find(list, p.topic) || goalTopic(list, goal));
// What a day is made of: each topic once, the one with the most first. things: [{ topic, tint }]
export function blendDay(things) {
  const by = new Map();
  for (const { topic, tint } of things) { const key = topic ? topic.id : tint && `tint:${tint}`; if (!key) continue; const x = by.get(key) || { name: topic?.name || '', tint: topic ? topic.tint : tint, n: 0 }; x.n++; by.set(key, x); }
  return [...by.values()].sort((a, b) => b.n - a.n);
}
