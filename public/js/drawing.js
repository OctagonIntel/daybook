// What a drawing is made of. No screen here, so the tests can run it.
export const wash = 0.38; // how see-through a wash is
const n = x => Math.round(x * 10) / 10;
// A smooth line through the points: each one bends towards the middle of the next two.
export function thin(pts) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  if (pts.length === 1) return d + 'l.1 0';
  for (let i = 1; i < pts.length - 1; i++) d += `Q${pts[i][0]} ${pts[i][1]} ${n((pts[i][0] + pts[i + 1][0]) / 2)} ${n((pts[i][1] + pts[i + 1][1]) / 2)}`;
  return d + `L${pts.at(-1)[0]} ${pts.at(-1)[1]}`;
}
// Saved drawings may come from a restored file, so only real strokes get through.
export function readDrawing(text) {
  let d; try { d = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  if (!Array.isArray(d?.strokes)) return null;
  const size = (v, or) => (Number.isFinite(v) && v >= 20 && v <= 4000 ? v : or);
  return { w: size(d.w, 100), h: size(d.h, 100), strokes: d.strokes.slice(0, 5000).filter(s => s && /^#[0-9a-f]{6}$/i.test(s.c) && Number.isFinite(s.w) && s.w > 0 && s.w < 400 && typeof s.d === 'string' && /^M[-\d. LlQMm]+$/.test(s.d)).map(s => ({ c: s.c, w: s.w, d: s.d, ...(Number.isFinite(s.o) && s.o > 0 && s.o < 1 ? { o: s.o } : {}) })) };
}
