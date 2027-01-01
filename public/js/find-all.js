// Search over everything you've written. Every word has to be there; matches in a title come first, then the newest.
const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'");
export function findAll(query, docs) {
  const words = flat(query).split(/\s+/).filter(Boolean);
  if (!words.join('').length || words.join('').length < 2) return [];
  const start = (text, w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text);
  return docs.map(d => {
    const title = flat(d.title), body = flat(d.text);
    let score = 0;
    for (const w of words) { const s = start(title, w) ? 3 : title.includes(w) ? 2 : start(body, w) ? 1.5 : body.includes(w) ? 1 : 0; if (!s) return null; score += s; }
    return { ...d, score: score / words.length + (title === words.join(' ') ? 2 : 0) };
  }).filter(Boolean).sort((a, b) => Math.round(b.score) - Math.round(a.score) || (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title));
}
// The words found, as pieces to show: [{ text, hit }], starting near the first one.
export function pieces(text, query, room = 110) {
  const words = flat(query).split(/\s+/).filter(Boolean), low = [...text].map(c => flat(c).slice(0, 1) || ' ').join(''), chars = [...text], at = words.map(w => low.indexOf(w)).filter(i => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const from = chars.length > room ? Math.max(0, Math.min(at - 30, chars.length - room)) : 0, to = Math.min(chars.length, from + room), hit = new Array(chars.length).fill(false);
  for (const w of words) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) hit.fill(true, i, i + w.length);
  const out = [];
  for (let i = from; i < to; i++) { if (out.length && out.at(-1).hit === hit[i]) out.at(-1).text += chars[i]; else out.push({ text: chars[i], hit: hit[i] }); }
  if (from > 0) out.unshift({ text: '…', hit: false }); if (to < chars.length) out.push({ text: '…', hit: false });
  return out;
}
