'use strict';

const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');

// A fake hasher: tests never need real bcrypt, and the stored value is visibly not the password.
const fakeHasher = {
  hash: async (password) => `hashed:${password}`,
  verify: async (password, hash) => hash === `hashed:${password}`,
};

const NOW = new Date('2026-12-01T10:00:00.000Z');

async function setup() {
  const db = await openDb(':memory:');
  const services = createServices({ db, hasher: fakeHasher, now: () => NOW });
  const alice = await services.auth.register({ email: 'alice@example.com', password: 'password-1', displayName: 'Alice' });
  const bob = await services.auth.register({ email: 'bob@example.com', password: 'password-2', displayName: 'Bob' });
  const carol = await services.auth.register({ email: 'carol@example.com', password: 'password-3', displayName: 'Carol' });
  return { db, s: services, alice, bob, carol, now: NOW };
}

// Runs fn and returns the thrown AppError (or fails if nothing was thrown).
function thrown(fn) {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      return result.then(
        () => { throw new Error('expected an error'); },
        (e) => e,
      );
    }
  } catch (e) {
    return e;
  }
  throw new Error('expected an error');
}

module.exports = { setup, thrown, fakeHasher, NOW };
