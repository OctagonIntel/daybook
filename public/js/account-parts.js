// Small pieces the account forms share, and what's open or going on there.
import { h, ui, toast, requestRender } from './core.js';
import { say } from './reset.js';

export const a = ui.account = { open: '', two: null, error: '', busy: false, info: null, spare: '' }; // two: null while unknown, then '' or the id of your authenticator
document.addEventListener('signed-out', () => Object.assign(a, { open: '', two: null, error: '', fresh: null, info: null, spare: '', mailed: '', unsure: false }));
export const show = patch => { Object.assign(a, { error: '' }, patch); requestRender(); };
export async function busy(fn) { if (a.busy) return; show({ busy: true }); try { await fn(); } catch (e) { a.error = e.code === 'invalid_credentials' ? 'That isn’t your current password.' : say(e); } a.busy = false; requestRender(); }

export const oops = () => a.error && h('p', { class: 'error', role: 'alert' }, a.error);
export const row = (title, about, ...end) => h('div', { class: 'setting' }, h('div', {}, h('span', {}, title), about && h('span', { class: 'meta' }, about)), end);
export const opener = (id, text, name) => h('button', { k: 'open' + id, 'aria-expanded': String(a.open === id), 'aria-label': name && `${a.open === id ? 'Close' : text}: ${name}`, onclick: () => show({ open: a.open === id ? '' : id, fresh: null, spare: '' }) }, a.open === id ? 'Close' : text);
export const secret = (k, auto) => h('input', { k, type: 'password', autocomplete: auto, required: true, maxlength: 72 });
export const codeBox = k => h('input', { k, class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true, placeholder: '000000' });
export const digits = el => el.value.replace(/\D/g, '');
export const neat = code => code.match(/.{1,4}/g).join('-');
export const copy = async (text, said = 'Copied') => { try { await navigator.clipboard.writeText(text); toast(said); } catch { toast('Copying isn’t allowed here'); } };
