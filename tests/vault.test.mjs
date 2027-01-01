import test from 'node:test';
import assert from 'node:assert/strict';
import * as vault from '../public/js/vault.js';

test('photos open only with the right passphrase, untouched and under their own name', async () => {
  const { lock, key } = await vault.create('correct horse battery');
  const photo = new TextEncoder().encode('a private photo');
  const sealed = await vault.seal(key, photo, 'photo:1');
  assert.ok(!Buffer.from(sealed).includes('private'));
  assert.deepEqual(await vault.unseal(await vault.open(lock, 'correct horse battery'), sealed, 'photo:1'), photo);
  await assert.rejects(vault.open(lock, 'correct horse batterz'));
  await assert.rejects(vault.unseal(key, sealed, 'photo:2'));
  const changed = sealed.slice(); changed[20] ^= 1;
  await assert.rejects(vault.unseal(key, changed, 'photo:1'));
  const next = await vault.rewrap(lock, 'correct horse battery', 'a new passphrase');
  assert.deepEqual(await vault.unseal(await vault.open(next, 'a new passphrase'), sealed, 'photo:1'), photo);
  await assert.rejects(vault.open(next, 'correct horse battery'));
  assert.deepEqual(await vault.unsealText(key, await vault.sealText(key, { note: 'héllo' }, 'n'), 'n'), { note: 'héllo' });
});
