'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/data/db');
const { createSessionStore } = require('../src/infra/sessionStore');

class FakeStore {}
const at = (iso) => () => new Date(iso);
const call = (fn) => new Promise((resolve, reject) => fn((error, value) => (error ? reject(error) : resolve(value))));

async function store(nowIso = '2026-12-01T10:00:00.000Z') {
  const db = await openDb();
  let clock = new Date(nowIso);
  const s = createSessionStore({ db, Store: FakeStore, now: () => clock });
  return { db, s, setNow: (iso) => { clock = new Date(iso); } };
}

test('AC-60 a saved session is handed back after a restart (a new store on the same database)', async () => {
  const { db, s } = await store();
  await call((cb) => s.set('abc', { userId: 4, cookie: {} }, cb));
  const again = createSessionStore({ db, Store: FakeStore, now: at('2026-12-01T11:00:00.000Z') });
  assert.deepEqual(await call((cb) => again.get('abc', cb)), { userId: 4, cookie: {} });
  assert.ok(s instanceof FakeStore);
});

test('AC-60 an unknown or expired session is not handed back', async () => {
  const { s, setNow } = await store();
  assert.equal(await call((cb) => s.get('nope', cb)), null);
  await call((cb) => s.set('old', { cookie: { expires: '2026-12-02T10:00:00.000Z' } }, cb));
  setNow('2026-12-03T10:00:00.000Z');
  assert.equal(await call((cb) => s.get('old', cb)), null);
});

test('AC-60 saving again replaces the data, touch extends the life, destroy removes it', async () => {
  const { db, s } = await store();
  await call((cb) => s.set('k', { v: 1, cookie: {} }, cb));
  await call((cb) => s.set('k', { v: 2, cookie: {} }, cb));
  assert.equal((await call((cb) => s.get('k', cb))).v, 2);
  await call((cb) => s.touch('k', { cookie: { expires: '2027-01-01T00:00:00.000Z' } }, cb));
  assert.equal((await db.get('SELECT expires_at FROM sessions WHERE sid = ?', ['k'])).expires_at, '2027-01-01T00:00:00.000Z');
  await call((cb) => s.destroy('k', cb));
  assert.equal(await call((cb) => s.get('k', cb)), null);
});

test('AC-60 expired sessions are swept out, at most once a minute', async () => {
  const { db, s, setNow } = await store();
  await call((cb) => s.set('gone', { cookie: { expires: '2026-12-01T10:00:30.000Z' } }, cb));
  setNow('2026-12-01T10:05:00.000Z');
  await call((cb) => s.set('fresh', { cookie: {} }, cb));
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM sessions')).n, 1);
  await call((cb) => s.set('fresh2', { cookie: {} }, cb)); // inside the minute: no sweep needed, still works
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM sessions')).n, 2);
});

test('AC-60 a database failure reaches the caller as an error, not a crash', async () => {
  const { db, s } = await store();
  await db.exec('DROP TABLE sessions');
  await assert.rejects(call((cb) => s.get('x', cb)));
});
