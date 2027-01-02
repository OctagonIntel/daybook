import test from 'node:test';
import assert from 'node:assert/strict';
import { missing, passIn, deviceName } from '../public/js/way-in.js';

test('a new password is told what it still needs', () => {
  assert.equal(missing('Steamed-Buns-42'), ''); assert.equal(missing('Steamed Buns 42'), 'a symbol, like ! or ?');
  assert.equal(missing(''), 'at least 12 characters, a small letter, a capital, a number and a symbol, like ! or ?');
  assert.equal(missing('Aa1!'), 'at least 12 characters'); assert.equal(missing('steamed-buns-42'), 'a capital');
});
test('only a reset link counts, and a used one says so', () => {
  assert.deepEqual(passIn('#access_token=a&refresh_token=b&expires_in=3600&type=recovery'), { kind: 'reset', access: 'a', refresh: 'b', expires: 3600 });
  for (const no of ['', '#', '#settings', '#type=recovery', '#access_token=a&type=magiclink', '#access_token=a']) assert.equal(passIn(no), null, no);
  assert.deepEqual(passIn('#error=access_denied&error_code=otp_expired&error_description=%3Cb%3Ex'), { failed: true });
});
test('links for a new email are told apart, halfway and done', () => {
  assert.equal(passIn('#access_token=a&refresh_token=b&expires_in=3600&type=email_change').kind, 'email');
  assert.deepEqual(passIn('#message=Confirmation+link+accepted.+Please+proceed+to+confirm+link+sent+to+the+other+email&sb='), { kind: 'half' }); assert.equal(passIn('#message=hello'), null);
});
test('devices get a name people know', () => {
  assert.equal(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'iPhone, Safari');
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'), 'Windows computer, Edge');
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'), 'Android phone, Chrome'); assert.equal(deviceName(null), 'A device');
});
