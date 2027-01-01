// Encryption for private photos. Everything is locked with a passphrase that never leaves this device.
// A random key encrypts the photos; the passphrase only wraps that key, so it can be changed without re-uploading.
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
export const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n));
const ROUNDS = 600000;

async function wrapper(passphrase, salt, rounds) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function wrap(raw, passphrase) {
  const salt = random(16), iv = random(12);
  const key = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await wrapper(passphrase, salt, ROUNDS), raw));
  return { salt: b64(salt), iv: b64(iv), key: b64(key), rounds: ROUNDS };
}
const unwrap = async (lock, passphrase) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(lock.iv) }, await wrapper(passphrase, unb64(lock.salt), lock.rounds), unb64(lock.key)));
const load = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function create(passphrase) { const raw = random(32); return { lock: await wrap(raw, passphrase), key: await load(raw) }; }
export const open = async (lock, passphrase) => load(await unwrap(lock, passphrase)); // throws if the passphrase is wrong
export const rewrap = async (lock, old, next) => wrap(await unwrap(lock, old), next);

// name ties the bytes to one photo, so files can't be swapped around unnoticed.
export async function seal(key, bytes, name) {
  const iv = random(12), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, key, bytes));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return out;
}
export const unseal = async (key, bytes, name) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: enc.encode(name) }, key, bytes.slice(12)));
export const sealText = async (key, value, name) => b64(await seal(key, enc.encode(JSON.stringify(value)), name));
export const unsealText = async (key, text, name) => JSON.parse(dec.decode(await unseal(key, unb64(text), name)));
