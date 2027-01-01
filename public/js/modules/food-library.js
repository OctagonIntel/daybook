// kcal and macros for about 1,600 everyday foods (USDA FoodData Central, public domain), searched on this device.
// Packaged foods can be looked up by barcode at Open Food Facts; only the barcode is sent.
import { norm } from './food-text.js';

let list;
const load = () => (list ||= fetch('foods.json').then(r => r.json()).catch(() => { list = null; return []; }));
const round = n => Math.round(n * 10) / 10;

// Values per portion, from values per 100 g.
function portion([name, kcal, p, c, f, text, grams]) {
  const k = (grams || 100) / 100;
  return { name, kcal: Math.round(kcal * k), p: round(p * k), c: round(c * k), f: round(f * k), portion: grams ? `${text} (${grams} g)` : '100 g' };
}
export async function search(text, max = 6) {
  const words = norm(text).split(/[\s,]+/).filter(Boolean).map(w => (w.length > 3 ? w.replace(/(es|s)$/, '') : w));
  if (!words.length || norm(text).length < 2) return [];
  const score = name => {
    const n = name.toLowerCase();
    if (!words.every(w => n.includes(w))) return null;
    return (new RegExp(`^${words[0].replace(/[^\w]/g, '')}(s|es)?\\b`).test(n) ? 65 : n.startsWith(words[0]) ? 45 : 0) + (/(^|, )(raw|cooked, no added fat|plain)$/.test(n) ? 12 : 0) + (words.every(w => new RegExp(`(^|[\\s,(])${w.replace(/[^\w]/g, '')}`).test(n)) ? 20 : 0) - n.length / 4;
  };
  return (await load()).map(x => [score(x[0]), x]).filter(x => x[0] !== null).sort((a, b) => b[0] - a[0]).slice(0, max).map(x => portion(x[1]));
}
export async function barcode(code) {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) throw new Error('A barcode has 8 to 14 digits.');
  let data;
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=product_name,brands,serving_quantity,nutriments`, { credentials: 'omit' });
    if (res.status !== 404 && !res.ok) throw 0;
    data = await res.json();
  } catch { throw new Error('Can’t reach Open Food Facts right now.'); }
  const n = data.product?.nutriments, kcal = n?.['energy-kcal_100g'];
  if (typeof kcal !== 'number') throw new Error('That barcode isn’t listed with its kcal. Type the numbers from the packet instead.');
  const grams = Number(data.product.serving_quantity) || 0, name = [data.product.brands?.split(',')[0], data.product.product_name].filter(Boolean).join(' ').slice(0, 120) || `Product ${digits}`;
  return portion([name, kcal, n.proteins_100g || 0, n.carbohydrates_100g || 0, n.fat_100g || 0, ...(grams ? ['1 serving', grams] : [])]);
}
