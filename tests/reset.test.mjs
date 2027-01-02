import test from 'node:test';
import assert from 'node:assert/strict';
import { missing, passIn } from '../public/js/way-in.js';

test('a new password is told what it still needs', () => {
  assert.equal(missing('Steamed-Buns-42'), ''); assert.equal(missing('Steamed Buns 42'), 'a symbol, like ! or ?');
  assert.equal(missing(''), 'at least 12 characters, a small letter, a capital, a number and a symbol, like ! or ?');
  assert.equal(missing('Aa1!'), 'at least 12 characters'); assert.equal(missing('steamed-buns-42'), 'a capital');
});
test('only a reset link counts, and a used one says so', () => {
  assert.deepEqual(passIn('#access_token=a&refresh_token=b&expires_in=3600&type=recovery'), { access: 'a', refresh: 'b', expires: 3600 });
  for (const no of ['', '#', '#settings', '#type=recovery', '#access_token=a&type=magiclink', '#access_token=a']) assert.equal(passIn(no), null, no);
  assert.deepEqual(passIn('#error=access_denied&error_code=otp_expired&error_description=%3Cb%3Ex'), { failed: true });
});
