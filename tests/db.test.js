'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb, migrate } = require('../src/data/db');
const { createServices } = require('../src/services');
const { fakeHasher } = require('./helpers');

test('AC-37 migrations are recorded and running them again changes nothing', async () => {
  const db = await openDb();
  const before = await db.all('SELECT name FROM schema_migrations ORDER BY name');
  assert.deepEqual(before.map((r) => r.name), ['001_initial.sql', '002_session_tokens.sql', '003_sessions.sql', '004_profile.sql']);
  await migrate(db);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM schema_migrations')).n, 4);
});

test('AC-37 a failed transaction rolls back every change in it', async () => {
  const db = await openDb();
  await db.run("INSERT INTO users (email, display_name) VALUES ('a@example.com', 'A')");
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.run("INSERT INTO users (email, display_name) VALUES ('b@example.com', 'B')");
      throw new Error('boom');
    }),
    /boom/,
  );
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM users')).n, 1);
});

test('AC-37 work queued behind a transaction waits for it to finish', async () => {
  const db = await openDb();
  const order = [];
  const slow = db.transaction(async (tx) => {
    await tx.run("INSERT INTO users (email, display_name) VALUES ('a@example.com', 'A')");
    await new Promise((resolve) => setTimeout(resolve, 20));
    order.push('transaction done');
  });
  const read = db.get('SELECT COUNT(*) AS n FROM users').then((row) => {
    order.push(`read saw ${row.n}`);
  });
  await Promise.all([slow, read]);
  assert.deepEqual(order, ['transaction done', 'read saw 1']);
});

test('AC-37 the services use the real clock when none is injected', async () => {
  const s = createServices({ db: await openDb(), hasher: fakeHasher });
  const host = await s.auth.register({ email: 'h@example.com', password: 'password-1' });
  const club = await s.clubs.createClub(host.id, { name: 'Clock club', capacity: 2 });
  const soon = new Date(Date.now() + 3_600_000).toISOString();
  await s.meetings.createMeeting(host.id, club.id, { startsAt: soon, placeOrLink: 'Online', topic: 'Real clock' });
  await s.memberships.join(host.id, club.id);
  assert.equal((await s.meetings.listUpcomingForUser(host.id)).length, 1);
});
