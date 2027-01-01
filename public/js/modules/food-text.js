// Reads lines such as "2 eggs", "200 g beef" or "Beans x3".
const SIZES = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000] };
const COUNTED = /^(?:cans?|tins?|packs?|packets?|bottles?|slices?|cups?|pieces?|cloves?)\s+(?:of\s+)?(?=\S)/i;
const num = s => ({ '½': 0.5, '¼': 0.25, '¾': 0.75 })[s] ?? Number(s.replace(',', '.'));

export const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
// "Eggs" and "egg" are the same food.
export const foodKey = s => norm(s).replace(/([^s])s$/, '$1').replace(/(?<=\w{2})oe$/, 'o').replace(/(?<=\w{2})ie$/, 'y').slice(0, 200);

export function parse(text) {
  let rest = text.replace(/\s+/g, ' ').trim(), qty = 1, unit = '';
  const size = rest.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\s+(?:of\s+)?(\S.*)$/i);
  const lead = rest.match(/^(\d+(?:[.,]\d+)?|[½¼¾])\s*(?:[x×]\s*)?\s(\S.*)$/i) || rest.match(/^(\d+)\s*[x×]\s*(\S.*)$/i);
  const tail = rest.match(/^(.*\S)\s*[x×]\s*(\d+)$/i);
  if (size) [qty, unit, rest] = [num(size[1]), size[2].toLowerCase(), size[3]];
  else if (lead) [qty, rest] = [num(lead[1]), lead[2].replace(COUNTED, '')];
  else if (tail) [rest, qty] = [tail[1], num(tail[2])];
  return { qty: qty || 1, unit, name: rest };
}
// How many portions a line stands for, given what one portion is ("100 g"). Weights we can't compare count as one.
export function portions({ qty, unit }, portion) {
  if (!unit) return qty;
  const one = (portion || '').match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/i);
  const a = SIZES[unit], b = one && SIZES[one[2].toLowerCase()];
  return b && a[0] === b[0] && num(one[1]) > 0 ? Math.round(((qty * a[1]) / (num(one[1]) * b[1])) * 100) / 100 : 1;
}
