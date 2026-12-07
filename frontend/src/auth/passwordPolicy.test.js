import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword, isPasswordValid } from './passwordPolicy.js';

test('matches the backend rules', () => {
  assert.ok(isPasswordValid('Wolly-Bear-2026'));
  assert.ok(!isPasswordValid('short'));
  assert.ok(!isPasswordValid('alllowercase1!'));
  assert.ok(!isPasswordValid('NoDigitsHere!'));
  assert.ok(!isPasswordValid('NoSpecial123'));
  const seventyTwo = 'A1!' + 'a'.repeat(69);
  assert.ok(isPasswordValid(seventyTwo));
  assert.ok(!isPasswordValid(seventyTwo + 'a'));
  assert.equal(checkPassword('A1!' + 'é'.repeat(35)).find((r) => r.id === 'maxBytes').ok, false);
});
