import test from 'node:test';
import assert from 'node:assert/strict';
import { isPasswordValid } from './passwordPolicy.js';

test('any password is allowed, except empty or over 72 bytes', () => {
  assert.ok(isPasswordValid('a'));
  assert.ok(isPasswordValid('coolpassword123'));
  assert.ok(!isPasswordValid(''));
  assert.ok(isPasswordValid('a'.repeat(72)));
  assert.ok(!isPasswordValid('a'.repeat(73)));
  assert.ok(!isPasswordValid('é'.repeat(37)), '74 bytes in UTF-8');
});
