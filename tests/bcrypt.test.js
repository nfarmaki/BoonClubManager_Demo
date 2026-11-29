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
