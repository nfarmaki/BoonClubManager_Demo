'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/data/db');
const { createServices } = require('../src/services');
const { createLoginLimiter } = require('../src/infra/loginLimiter');
const { fakeHasher, thrown, NOW } = require('./helpers');

const MINUTE = 60 * 1000;

// Services on a clock the test can move, and a hasher that counts how often it is asked.
async function world() {
  let clock = new Date(NOW);
  const calls = { verify: 0 };
  const hasher = { ...fakeHasher, verify: (...args) => { calls.verify += 1; return fakeHasher.verify(...args); } };
  const db = await openDb();
  const s = createServices({ db, hasher, now: () => clock });
  await s.auth.register({ email: 'alice@example.com', password: 'password-1' });
  await s.auth.register({ email: 'bob@example.com', password: 'password-2' });
  return { s, calls, advance: (ms) => { clock = new Date(clock.getTime() + ms); }, db };
}

const wrong = (s, email = 'alice@example.com', ip = '1.1.1.1') => thrown(() => s.auth.login({ email, password: 'nope-nope' }, { address: ip }));

test('AC-68 five wrong passwords block that account from that address, even for the right password, with a 429', async () => {
  const { s } = await world();
  for (let i = 0; i < 5; i += 1) assert.equal((await wrong(s)).status, 401);
  const blocked = await thrown(() => s.auth.login({ email: 'alice@example.com', password: 'password-1' }, { address: '1.1.1.1' }));
  assert.equal(blocked.status, 429);
  assert.match(blocked.message, /Too many sign-in attempts. Try again in 15 min/);
});

test('AC-68 the block does not reach other accounts or other addresses, and it ends after 15 minutes', async () => {
  const { s, advance } = await world();
  for (let i = 0; i < 5; i += 1) await wrong(s);
  assert.equal((await s.auth.login({ email: 'bob@example.com', password: 'password-2' }, { address: '1.1.1.1' })).email, 'bob@example.com');
  assert.equal((await s.auth.login({ email: 'alice@example.com', password: 'password-1' }, { address: '2.2.2.2' })).email, 'alice@example.com');
  advance(14 * MINUTE);
  assert.equal((await thrown(() => s.auth.login({ email: 'alice@example.com', password: 'password-1' }, { address: '1.1.1.1' }))).status, 429);
  advance(2 * MINUTE);
  assert.equal((await s.auth.login({ email: 'alice@example.com', password: 'password-1' }, { address: '1.1.1.1' })).email, 'alice@example.com');
});

test('AC-68 a good sign-in clears the count, and a login with no address given still works', async () => {
  const { s } = await world();
  for (let i = 0; i < 4; i += 1) await wrong(s);
  await s.auth.login({ email: 'alice@example.com', password: 'password-1' }, { address: '1.1.1.1' });
  for (let i = 0; i < 4; i += 1) assert.equal((await wrong(s)).status, 401); // a fresh count, not 4 + 4
  assert.equal((await s.auth.login({ email: 'bob@example.com', password: 'password-2' })).email, 'bob@example.com');
});

test('AC-68 one address trying many accounts is blocked after 20 failures, and unknown or malformed e-mails count too', async () => {
  const { s } = await world();
  for (let i = 0; i < 20; i += 1) assert.equal((await wrong(s, `ghost${i}@example.com`, '9.9.9.9')).status, 401);
  assert.equal((await wrong(s, 'bob@example.com', '9.9.9.9')).status, 429);
  assert.equal((await thrown(() => s.auth.login({ email: 7, password: 'x' }, { address: '8.8.8.8' }))).status, 401);
});

test('AC-69 a password longer than 72 bytes is refused as wrong without being hashed', async () => {
  const { s, calls } = await world();
  const error = await thrown(() => s.auth.login({ email: 'alice@example.com', password: 'x'.repeat(100000) }, { address: '3.3.3.3' }));
  assert.equal(error.status, 401);
  assert.equal(error.message, 'Invalid email or password.');
  assert.equal(calls.verify, 0);
});

test('AC-68 the limiter forgets old failures and old entries', () => {
  let t = 0;
  const limiter = createLoginLimiter({ now: () => new Date(t), maxPerAccount: 2, maxPerAddress: 100, windowMs: 1000 });
  assert.equal(limiter.retryAfterMs('ip', 'a@x'), 0);
  limiter.recordFailure('ip', 'a@x');
  limiter.recordFailure('ip', 'a@x');
  assert.equal(limiter.retryAfterMs('ip', 'a@x'), 1000);
  t = 400;
  assert.equal(limiter.retryAfterMs('ip', 'a@x'), 600);
  t = 1001;
  assert.equal(limiter.retryAfterMs('ip', 'a@x'), 0);
  assert.equal(limiter.size(), 0);
});

test('AC-70 two first-time Google sign-ins for the same person at the same moment give one account, one identity and the same user', async () => {
  const { s, db } = await world();
  const profile = { provider: 'google', subject: 'g-123', email: 'new@example.com', emailVerified: true, displayName: 'New Reader' };
  const [a, b] = await Promise.all([s.auth.signInWithProvider(profile), s.auth.signInWithProvider(profile)]);
  assert.equal(a.id, b.id);
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM users WHERE email = 'new@example.com'")).n, 1);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM auth_identities')).n, 1);
});

test('AC-70 a duplicate-key error while linking is retried once, and any other error is not hidden', async () => {
  const { db } = await world();
  const profile = { provider: 'google', subject: 'g-9', email: 'late@example.com', emailVerified: true, displayName: 'Late' };
  const flaky = (error, times) => {
    let left = times;
    return { ...db, transaction: (fn) => (left-- > 0 ? Promise.reject(error) : db.transaction(fn)) };
  };
  const duplicate = Object.assign(new Error('duplicate key'), { code: '23505' });
  const once = createServices({ db: flaky(duplicate, 1), hasher: fakeHasher, now: () => NOW });
  assert.equal((await once.auth.signInWithProvider(profile)).email, 'late@example.com');
  const twice = createServices({ db: flaky(duplicate, 2), hasher: fakeHasher, now: () => NOW });
  await assert.rejects(twice.auth.signInWithProvider({ ...profile, subject: 'g-10', email: 'later@example.com' }), /duplicate key/);
  const broken = createServices({ db: flaky(new Error('disk full'), 1), hasher: fakeHasher, now: () => NOW });
  await assert.rejects(broken.auth.signInWithProvider({ ...profile, subject: 'g-11', email: 'x@example.com' }), /disk full/);
});
