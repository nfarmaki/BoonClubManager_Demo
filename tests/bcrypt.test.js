'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const hasher = require('../src/infra/bcryptHasher');

test('AC-1 the real hasher produces a bcrypt hash that verifies only the right password', async () => {
  const hash = await hasher.hash('correct horse battery');
  assert.match(hash, /^\$2[aby]\$10\$/);
  assert.notEqual(hash, 'correct horse battery');
  assert.equal(await hasher.verify('correct horse battery', hash), true);
  assert.equal(await hasher.verify('wrong password', hash), false);
});

test('AC-69 with the real hasher a 72-byte password works, also when made of two-byte letters, and a change in its last byte is noticed', async () => {
  const plain = 'a'.repeat(72);
  const accented = 'é'.repeat(36); // 72 bytes
  for (const password of [plain, accented]) {
    assert.equal(Buffer.byteLength(password), 72);
    const hash = await hasher.hash(password);
    assert.equal(await hasher.verify(password, hash), true);
    assert.equal(await hasher.verify(`${password.slice(0, -1)}b`, hash), false);
  }
});
