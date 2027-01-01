// Private photos: encrypted on this device before upload, so the server only ever holds scrambled bytes.
import { register, all, get, set, newId, settings, h, ui, today, fmt, daysBetween, toast, requestRender } from '../core.js';
import { upload, fetchFile, deleteFiles } from '../cloud.js';
import * as vault from '../vault.js';

const MIN = 10;
let key = null, meta = new Map(), pictures = new Map(), timer = 0, busy = '';
const fileOf = id => id.slice('photo:'.length);

export function lock() {
  for (const url of pictures.values()) if (typeof url === 'string') URL.revokeObjectURL(url);
  key = null; meta = new Map(); pictures = new Map(); ui.photo = null; clearTimeout(timer);
  requestRender();
}
const minutes = () => Number(settings().photoLock) || 5;
const touch = () => { if (key) { clearTimeout(timer); timer = setTimeout(lock, minutes() * 60000); } };
for (const t of ['pointerdown', 'keydown']) addEventListener(t, touch, true);
document.addEventListener('visibilitychange', () => { if (document.hidden && key && !busy) lock(); });
addEventListener('pagehide', () => { if (key) lock(); });

// ---------- opening ----------
function gate() {
  const saved = get('vault'), first = !saved;
  const pass = h('input', { type: 'password', autocomplete: first ? 'new-password' : 'off', required: true, minlength: first ? MIN : 1, maxlength: 200 });
  const again = first && h('input', { type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const sure = first && h('input', { type: 'checkbox', required: true });
  const note = h('p', { class: 'error', role: 'alert' });
  const go = h('button', { class: 'primary' }, first ? 'Create private album' : 'Unlock');
  return h('div', { class: 'page narrow' }, h('h2', {}, first ? 'A private album' : 'Photos are locked'),
    first ? h('p', {}, 'Photos are encrypted on your device with a passphrase only you know. Nobody else can open them, including whoever runs the database.') : h('p', {}, 'Enter your photo passphrase.'),
    h('form', {
      class: 'stack', onsubmit: async e => {
        e.preventDefault();
        if (first && pass.value !== again.value) { note.textContent = 'Those two don’t match.'; return; }
        go.disabled = true; go.textContent = 'One moment…'; note.textContent = '';
        try {
          if (first) { const v = await vault.create(pass.value); set('vault', { type: 'vault', ...v.lock, deleted: false }); key = v.key; } else key = await vault.open(saved, pass.value);
          touch();
          requestRender();
        } catch { go.disabled = false; go.textContent = first ? 'Create private album' : 'Unlock'; note.textContent = first ? 'This browser couldn’t create the album.' : 'That passphrase doesn’t open it.'; }
      },
    }, h('label', {}, first ? `Passphrase (at least ${MIN} characters)` : 'Passphrase', pass), again && h('label', {}, 'Once more', again),
    first && h('label', { class: 'itemtext' }, sure, h('span', {}, 'I understand that if I forget this passphrase, the photos can’t be recovered by anyone.')), go, note));
}

// ---------- photos ----------
async function shrink(file, size, quality) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = h('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height); // redrawing also drops the location and camera details
  image.close();
  const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', quality));
  if (!blob) throw new Error('unreadable');
  return new Uint8Array(await blob.arrayBuffer());
}
async function add(files, tag) {
  let saved = 0;
  for (const file of files) {
    if (!key) break;
    busy = `Encrypting and saving ${saved + 1} of ${files.length}…`; requestRender();
    const using = key, id = newId('photo'), name = fileOf(id);
    try {
      const [full, thumb] = [await shrink(file, 1800, 0.86), await shrink(file, 360, 0.75)];
      await upload(name, await vault.seal(using, full, id));
      await upload(name + '.s', await vault.seal(using, thumb, id + '.s'));
      const taken = file.lastModified ? new Date(file.lastModified - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : today();
      set(id, { type: 'photo', sealed: await vault.sealText(using, { date: taken > today() ? today() : taken, tag, note: '' }, id + '.m') });
      saved++;
    } catch (e) { toast(e.message === 'unreadable' || e.name === 'InvalidStateError' ? 'That file isn’t a photo this browser can read.' : e.status ? `Couldn’t save the photo: ${e.message}` : 'Couldn’t reach the photo store. Check your connection.'); break; }
  }
  busy = '';
  if (saved) toast(`${saved} ${saved === 1 ? 'photo' : 'photos'} saved, encrypted`);
  if (document.hidden) lock(); else requestRender();
}
function picture(id, small) {
  const name = id + (small ? '.s' : '');
  if (!pictures.has(name)) {
    pictures.set(name, null);
    const using = key;
    fetchFile(fileOf(id) + (small ? '.s' : '')).then(b => vault.unseal(using, b, name)).then(b => { if (key === using) { pictures.set(name, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))); requestRender(); } }).catch(() => { if (key === using) { pictures.set(name, false); requestRender(); } });
  }
  const url = pictures.get(name);
  return url ? h('img', { src: url, alt: '' }) : h('span', { class: 'waiting' }, url === false ? 'Can’t load' : '…');
}
function details() {
  const using = key;
  for (const p of all('photo')) {
    const old = meta.get(p.id);
    if (old?.from === p.sealed) continue;
    meta.set(p.id, { ...(old || {}), from: p.sealed });
    vault.unsealText(using, p.sealed, p.id + '.m').then(m => { if (key === using) { meta.set(p.id, { ...m, from: p.sealed }); requestRender(); } }).catch(() => {});
  }
  return all('photo').map(p => ({ id: p.id, ...meta.get(p.id) })).filter(p => p.date).sort((a, b) => b.date.localeCompare(a.date));
}
const edit = async (p, patch) => { const { id, from, ...m } = p; set(id, { sealed: await vault.sealText(key, { ...m, ...patch }, id + '.m') }); };
const day = d => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });

function one(p) {
  const date = h('input', { type: 'date', max: today(), value: p.date, 'aria-label': 'Date', onchange: e => e.target.value && edit(p, { date: e.target.value }) });
  const tag = h('input', { maxlength: 40, value: p.tag || '', 'aria-label': 'Album', placeholder: 'Album', onchange: e => edit(p, { tag: e.target.value.trim() }) });
  const note = h('input', { maxlength: 300, value: p.note || '', 'aria-label': 'Note', placeholder: 'Note', onchange: e => edit(p, { note: e.target.value.trim() }) });
  return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('button', { onclick: () => { ui.photo = null; requestRender(); } }, '‹ All photos'), h('button', { onclick: lock }, 'Lock now')),
    h('div', { class: 'bigphoto' }, picture(p.id)), h('div', { class: 'photometa' }, date, tag, note),
    ui.deleting === p.id ? h('div', { class: 'row' }, h('p', { class: 'error' }, 'Delete this photo for good? It can’t be brought back.'), h('button', {
      class: 'danger', onclick: async () => {
        try { await deleteFiles([fileOf(p.id), fileOf(p.id) + '.s']); } catch { return toast('Couldn’t delete it. Check your connection.'); }
        ui.deleting = ui.photo = null; set(p.id, { deleted: true, sealed: '' }); toast('Photo deleted');
      },
    }, 'Delete for good'), h('button', { onclick: () => { ui.deleting = null; requestRender(); } }, 'Keep it')) : h('button', { class: 'quiet', onclick: () => { ui.deleting = p.id; requestRender(); } }, 'Delete photo'));
}
function album() {
  const list = details(), tags = [...new Set(list.map(p => p.tag).filter(Boolean))].sort(), tag = tags.includes(ui.album) ? ui.album : '', shown = list.filter(p => !tag || p.tag === tag), open = list.find(p => p.id === ui.photo);
  if (open) return one(open);
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, oncancel: () => { busy = ''; }, onchange: e => { const files = [...e.target.files]; if (files.length) add(files, tag); else busy = ''; } });
  const first = shown.at(-1), last = shown[0], months = [...new Set(shown.map(p => p.date.slice(0, 7)))];
  return h('div', { class: 'page' }, h('div', { class: 'bar' }, h('h2', {}, 'Photos'), h('div', { class: 'row' }, h('button', { onclick: lock }, 'Lock now'), h('button', { class: 'primary', disabled: !!busy.trim(), onclick: () => { busy = ' '; file.click(); setTimeout(() => { if (busy === ' ') busy = ''; }, 120000); } }, 'Add photos'), file)),
    busy.trim() && h('p', { role: 'status' }, busy),
    tags.length > 0 && h('div', { class: 'chips' }, [['', 'All'], ...tags.map(t => [t, t])].map(([t, l]) => h('button', { 'aria-pressed': String(tag === t), onclick: () => { ui.album = t; requestRender(); } }, l))),
    shown.length > 1 && first.date !== last.date && h('section', { class: 'block' }, h('h3', {}, 'Then and now'), h('div', { class: 'compare' }, [first, last].map(p => h('figure', {}, h('button', { 'aria-label': `Open photo from ${day(p.date)}`, onclick: () => { ui.photo = p.id; requestRender(); } }, picture(p.id)), h('figcaption', {}, day(p.date))))), h('p', { class: 'meta' }, `${daysBetween(first.date, last.date)} days apart${tag ? '' : '. Pick an album to compare the same kind of photo'}.`)),
    months.length ? months.map(m => h('section', { class: 'block' }, h('h3', {}, fmt(m + '-01', { month: 'long', year: 'numeric' })), h('div', { class: 'photos' }, shown.filter(p => p.date.startsWith(m)).map(p => h('button', { 'aria-label': `Photo from ${day(p.date)}${p.tag ? `, ${p.tag}` : ''}`, onclick: () => { ui.photo = p.id; requestRender(); } }, picture(p.id, true)))))) : !busy.trim() && h('p', { class: 'empty' }, 'No photos yet. Use them to follow a place, a project or yourself over time. Photos stay locked until you enter your passphrase, and lock again when you leave.'));
}
// Used by Settings.
export function passphraseForm() {
  if (!get('vault')) return h('p', { class: 'meta' }, 'Open Photos to create your private album first.');
  const old = h('input', { type: 'password', autocomplete: 'off', required: true }), next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: MIN });
  const note = h('p', { class: 'error', role: 'alert' });
  return h('form', { class: 'stack', onsubmit: async e => { e.preventDefault(); note.textContent = ''; try { set('vault', await vault.rewrap(get('vault'), old.value, next.value)); old.value = next.value = ''; toast('Photo passphrase changed'); } catch { note.textContent = 'The current passphrase isn’t right.'; } } },
    h('label', {}, 'Current passphrase', old), h('label', {}, `New passphrase (at least ${MIN} characters)`, next), h('button', {}, 'Change passphrase'), note);
}
register({ id: 'photos', name: 'Photos', about: 'A private album, encrypted with your own passphrase.', view: () => (key && get('vault') ? album() : gate()) });
