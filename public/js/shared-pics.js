// Pictures in shared notes. Fetched when a note shows them and kept on this device, so they open offline too. A picture never changes:
// drawing on one makes a new one, and it's sent when the note is saved.
import { ui, newId, requestRender } from './core.js';
import * as cloud from './cloud.js';
import { sharedShelf as shelf } from './shelf.js';
import { picsIn } from './note-doc.js';

const kept = new Map(), asked = new Map(), nameOf = (thing, id) => `${thing}/${id}`;
const filled = shelf.all().then(all => { for (const [k, v] of all) if (!kept.has(k)) try { kept.set(k, JSON.parse(v)); } catch { /* unreadable: fetched again */ } if (all.size) requestRender(); });
document.addEventListener('signed-out', () => { kept.clear(); asked.clear(); shelf.clear(); });

function hold(thing, id, p) {
  const k = nameOf(thing, id), size = n => (Number.isFinite(n) ? n : undefined), tidy = { strokes: !!p.strokes, data: String(p.data || ''), w: size(p.w), h: size(p.h) };
  kept.set(k, tidy); shelf.put(k, JSON.stringify(tidy), () => {});
}
async function fetchThem(thing, ids) {
  for (let i = 0; i < ids.length; i += 10) { const me = cloud.user()?.id, got = await cloud.share('pictures', { thing, ids: ids.slice(i, i + 10) }); if (cloud.user()?.id !== me) return; for (const p of got || []) hold(thing, p.id, p); }
}
// The picture if it's here. Otherwise it's asked for, together with the others this page needs, and the page is drawn again.
let wanted = new Map();
export function picture(t, id) {
  const k = nameOf(t.id, id), here = kept.get(k);
  if (!here && t.pics?.includes(id) && Date.now() - (asked.get(k) || 0) > 20000) {
    asked.set(k, Date.now());
    if (!wanted.size) setTimeout(async () => { await filled; const now = wanted; wanted = new Map(); for (const [thing, ids] of now) try { await fetchThem(thing, ids.filter(x => !kept.has(nameOf(thing, x)))); } catch { /* offline: asked again later */ } requestRender(); }, 30);
    wanted.set(t.id, [...(wanted.get(t.id) || []), id]);
  }
  return here;
}
export function addPicture(thing, data) { const id = newId('pic'); hold(thing, id, data); return id; }
export async function sendPicture(thing, id, p) { await cloud.share('picture', { thing, id, picture: { strokes: !!p.strokes, data: p.data, w: p.w, h: p.h } }); hold(thing, id, p); }
// Before a note is saved, whatever it shows has to be there.
export async function sendMissing(t, body) { for (const id of picsIn(body)) { const p = kept.get(nameOf(t.id, id)); if (p && !t.pics?.includes(id)) await sendPicture(t.id, id, p); } }
// All of them, for a copy of the note. What can't be fetched is left out.
export async function allPictures(t) {
  await filled; const ids = t.pics || [];
  try { await fetchThem(t.id, ids.filter(id => !kept.has(nameOf(t.id, id)))); } catch { /* offline: only what's here */ }
  return ids.filter(id => kept.has(nameOf(t.id, id))).map(id => ({ id, ...kept.get(nameOf(t.id, id)) }));
}
// Lets go of pictures you can't see any more, except in the note that's open or has changes waiting to be saved.
export function sweepPictures(things, drafts) {
  for (const k of [...kept.keys()]) { const [thing, id] = k.split('/'), t = things.find(x => x.id === thing); if (t && (thing === ui.sharedopen || t.pics?.includes(id) || drafts[thing]?.body?.includes(id))) continue; kept.delete(k); asked.delete(k); shelf.put(k, '', () => {}); }
}
