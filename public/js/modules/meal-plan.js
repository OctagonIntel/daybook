// Chooses meals for empty slots. Plain sums, no guessing: what is at home counts most, then what you like, then a change.
const MEAT = 'chicken|beef|pork|bacon|ham|mince|sausage|chorizo|lamb|turkey|duck|steak|salami|pepperoni|meat|gelatine|dumplings', FISH = 'fish|salmon|tuna|cod|haddock|mackerel|sardine|anchov|prawn|shrimp|crab|lobster|mussel|squid|oyster|seafood', DAIRY = 'milk(?! of)|cheese|butter|cream|yogh?urt|halloumi|feta|mozzarella|parmesan|paneer', NUTS = 'nut|almond|cashew|pecan|pistachio|hazelnut|walnut|granola|pesto|satay';
const GROUPS = {
  vegetarian: `${MEAT}|${FISH}`, meat: MEAT, pescatarian: MEAT, vegan: `${MEAT}|${FISH}|${DAIRY}|egg|honey|mayonnaise`, fish: FISH, seafood: FISH, shellfish: 'prawn|shrimp|crab|lobster|mussel|squid|oyster|clam|seafood', dairy: `${DAIRY}|mayonnaise`, lactose: DAIRY, milk: DAIRY,
  nut: NUTS, peanut: 'peanut|satay|granola', gluten: 'bread|pasta|noodle|wrap|flour|couscous|bagel|dumpling|cracker|granola|oats|barley|soy sauce|stock cube', wheat: 'bread|pasta|noodle|wrap|flour|couscous|bagel|dumpling|cracker|soy sauce', egg: 'egg|mayonnaise|noodle', soy: 'soy|tofu|edamame|miso', pork: 'pork|bacon|ham\\b|sausage|chorizo|salami|pepperoni|dumpling',
};
const FREE = /\b(coconut|oat|almond|soy|soya|rice|peanut|cashew)\s+(milk|cream|yogh?urt|butter)/gi;
// The thing in this meal you don't eat, or ''. It only knows names, so it can't stand in for reading a label.
export function avoided(meal, avoid) {
  const text = `${meal.title}\n${meal.ingredients || ''}`.toLowerCase();
  return avoid.find(word => {
    const w = word.toLowerCase().trim().replace(/^(any|all|eating) /, ''), one = w.replace(/(ie|e)?s$/, e => (e === 'ies' ? 'y' : '')), key = [w, one].find(k => Object.hasOwn(GROUPS, k)), dairy = ['dairy', 'lactose', 'milk', 'vegan'].includes(key);
    const inside = dairy ? text.replace(FREE, '$1') : text;
    return new RegExp(`\\b(?:${key ? GROUPS[key] : (one || w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`).test(key === 'egg' || key === 'vegan' ? inside.replace(/\beggplant/g, '') : key === 'nut' ? inside.replace(/\b(coco|butter|dough)nut|nutmeg/g, '').replace(/nut/g, ' nut') : inside);
  }) || '';
}
const key = m => m.title.toLowerCase().trim();
// pool: [{ title, ingredients, rating, times, last, starter }]; need: what each would still take; used: titles already planned nearby.
export function rank(pool, needs, { date, used = [], avoid = [] }) {
  const taken = new Set(used.map(t => t.toLowerCase().trim()));
  return pool.map((m, i) => {
    const total = (m.ingredients || '').split('\n').filter(s => s.trim()).length, need = needs[i] || [], home = total ? (total - need.length) / total : 0.3, gap = m.last ? Math.abs(Date.parse(date) - Date.parse(m.last)) / 864e5 : 99;
    return { m, need, score: home * 3 + (home === 1 && total ? 0.5 : 0) + (m.rating ? (m.rating - 3) * 0.5 : 0) + Math.min(0.6, (m.times || 0) * 0.15) - (gap < 7 ? (7 - gap) * 0.3 : 0) - (m.starter ? 0.6 : 0) };
  }).filter(x => !taken.has(key(x.m)) && !avoided(x.m, avoid)).sort((a, b) => b.score - a.score || a.need.length - b.need.length || a.m.title.localeCompare(b.m.title));
}
// Fills each slot in turn. fit(chosen) says what every meal in the pool would still need once the chosen ones have used up the kitchen.
export function fill(slots, pool, fit, { used = [], avoid = [] } = {}) {
  const chosen = [];
  return slots.map(s => {
    const best = s.pick ? { m: s.pick, need: fit(chosen, [s.pick])[0] } : rank(pool, fit(chosen, pool), { date: s.date, avoid, used: [...used, ...slots.map(x => x.pick?.title).filter(Boolean), ...chosen.map(c => c.title), ...(s.not || [])] })[0];
    if (!best) return { ...s, pick: null, need: [] };
    chosen.push(best.m);
    return { ...s, pick: best.m, need: best.need };
  });
}
